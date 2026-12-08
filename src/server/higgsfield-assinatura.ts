// A assinatura da Higgsfield usada de dentro do servidor.
//
// POR QUE ISSO EXISTE
//
// A Higgsfield tem duas carteiras que não se falam:
//
//   1. api.higgsfield.ai        carteira de API, paga à parte, zerada aqui.
//                               É nela que `higgsfield-saldo.ts` bate.
//   2. fnf-api-gw.higgsfield.ai gateway do site, carteira da ASSINATURA
//                               (plano Ultra), onde estão os créditos e os
//                               modelos "ilimitados".
//
// A carteira 2 parecia inalcançável sem navegador. Não é: a CLI oficial
// (`@higgsfield/cli`) fala exatamente com ela, e autentica por Clerk OAuth 2.0
// PKCE. O que o navegador faz é só a primeira etapa; o que sobra dela é um
// refresh_token, e com ele o servidor renova sozinho, para sempre, sem
// navegador nenhum.
//
// Então o desenho é: o login acontece UMA vez, numa máquina com navegador
// (`higgsfield auth login` + `npm run hf:adotar`), o refresh_token vai para o
// banco, e a partir daí o app na Vercel renova o access_token quando precisa.
//
// O QUE PODE QUEBRAR, DITO NA CARA
//
//   - O Clerk ROTACIONA o refresh_token: cada renovação devolve um novo e
//     invalida o antigo. Se duas renovações rodarem ao mesmo tempo, uma grava
//     um token que a outra já matou e a conta cai. Por isso a renovação roda
//     dentro de uma transação com lock na própria linha (ver renovar()).
//   - O client_id saiu do binário da CLI, não de documentação. Se a Higgsfield
//     trocar, a renovação passa a responder 400 e o app volta para o LiteLLM
//     sozinho (imagem.ts já trata).
//   - Se o refresh_token for revogado (logout, troca de senha), só um novo
//     login resolve. O estado diz isso em vez de falhar calado.

import { sql } from "./db";

const BASE = "https://fnf-api-gw.higgsfield.ai/fnf";
const CLERK_TOKEN = "https://clerk.higgsfield.ai/oauth/token";
const CHAVE = "higgsfield_oauth";

/** do binário da CLI (vendor/hf.exe), ao lado da string "credentials.json" */
const CLIENT_ID_CLI = "sRGCQJvvJkPrrtRj5gXwyIMviMKs44qj";

/**
 * Modelo padrão de vídeo no gateway da assinatura.
 *
 * O nome saiu do exemplo da própria CLI (`generate create seedance_2_0`), não
 * de documentação, e o catálogo do plano muda. Confira com
 * `higgsfield model list --video` e troque em `app_settings.video_modelo` se
 * preciso: um job_type inexistente faz o gateway responder 400 na hora, sem
 * gastar crédito.
 */
export const MODELO_VIDEO_PADRAO = "seedance_2_0";

/** margem antes do vencimento: renova antes de o token morrer no meio de um job */
const MARGEM_SEGUNDOS = 120;

type Credencial = {
  refresh_token: string;
  access_token?: string;
  /** ISO. Ausente quando nunca renovou. */
  expira_em?: string;
  client_id?: string;
  /** ISO do último erro de renovação, se houver */
  erro_em?: string;
  erro?: string;
};

async function ler(): Promise<Credencial | null> {
  try {
    const [l] = await sql<{ value: string }[]>`
      select value from app_settings where key = ${CHAVE}`;
    if (!l?.value) return null;
    const c = JSON.parse(l.value) as Credencial;
    return c.refresh_token ? c : null;
  } catch {
    return null;
  }
}

async function gravar(c: Credencial): Promise<void> {
  await sql`
    insert into app_settings (key, value) values (${CHAVE}, ${JSON.stringify(c)})
    on conflict (key) do update set value = excluded.value`;
}

/**
 * Guarda o que o login no navegador produziu. Recebe o conteúdo do
 * credentials.json da CLI. Só o refresh_token importa de verdade: o
 * access_token que vem junto vence em minutos.
 */
export async function adotarCredencialDoLogin(cred: {
  refresh_token?: string;
  refreshToken?: string;
  access_token?: string;
  accessToken?: string;
  expires_in?: number;
  client_id?: string;
}): Promise<{ ok: true } | { ok: false; erro: string }> {
  const refresh = cred.refresh_token ?? cred.refreshToken;
  if (!refresh) {
    return { ok: false, erro: "o arquivo de credencial não tem refresh_token" };
  }
  const access = cred.access_token ?? cred.accessToken;
  await gravar({
    refresh_token: refresh,
    access_token: access,
    expira_em:
      access && cred.expires_in
        ? new Date(Date.now() + cred.expires_in * 1000).toISOString()
        : undefined,
    client_id: cred.client_id,
  });
  return { ok: true };
}

/** true quando há credencial de assinatura gravada */
export async function assinaturaConfigurada(): Promise<boolean> {
  return (await ler()) !== null;
}

/**
 * Troca o refresh_token por um access_token válido.
 *
 * Roda dentro de uma transação com `for update` na linha da credencial: como o
 * Clerk invalida o refresh antigo a cada troca, duas renovações simultâneas
 * (dois jobs do cron, por exemplo) derrubariam a conta. O lock serializa, e a
 * segunda chamada encontra o token que a primeira acabou de gravar e nem
 * renova.
 */
async function renovar(): Promise<string | null> {
  return sql.begin(async (tx) => {
    const [l] = await tx<{ value: string }[]>`
      select value from app_settings where key = ${CHAVE} for update`;
    if (!l?.value) return null;
    const c = JSON.parse(l.value) as Credencial;
    if (!c.refresh_token) return null;

    // quem esperou o lock pode já ter um token fresco
    if (c.access_token && c.expira_em) {
      const resta = (new Date(c.expira_em).getTime() - Date.now()) / 1000;
      if (resta > MARGEM_SEGUNDOS) return c.access_token;
    }

    const r = await fetch(CLERK_TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: c.refresh_token,
        client_id: c.client_id ?? CLIENT_ID_CLI,
      }),
    });

    if (!r.ok) {
      const corpo = (await r.text()).slice(0, 200);
      // grava o motivo: a tela precisa poder dizer "faça login de novo"
      const novo: Credencial = {
        ...c,
        access_token: undefined,
        expira_em: undefined,
        erro_em: new Date().toISOString(),
        erro: `Clerk recusou a renovação (${r.status}): ${corpo}`,
      };
      await tx`update app_settings set value = ${JSON.stringify(novo)} where key = ${CHAVE}`;
      return null;
    }

    const d = (await r.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!d.access_token) return null;

    const novo: Credencial = {
      // o Clerk rotaciona: o novo refresh substitui o antigo, que já morreu
      refresh_token: d.refresh_token ?? c.refresh_token,
      access_token: d.access_token,
      expira_em: new Date(Date.now() + (d.expires_in ?? 3600) * 1000).toISOString(),
      client_id: c.client_id,
    };
    await tx`update app_settings set value = ${JSON.stringify(novo)} where key = ${CHAVE}`;
    return d.access_token;
  });
}

/** access_token válido, renovando se preciso. null quando não há credencial. */
export async function tokenDaAssinatura(): Promise<string | null> {
  const c = await ler();
  if (!c) return null;
  if (c.access_token && c.expira_em) {
    const resta = (new Date(c.expira_em).getTime() - Date.now()) / 1000;
    if (resta > MARGEM_SEGUNDOS) return c.access_token;
  }
  return renovar();
}

async function chamar(
  rota: string,
  init?: { method?: string; body?: unknown },
): Promise<{ status: number; dados: unknown }> {
  const token = await tokenDaAssinatura();
  if (!token) return { status: 0, dados: null };
  const r = await fetch(`${BASE}${rota}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const txt = await r.text();
  let dados: unknown = txt;
  try {
    dados = JSON.parse(txt);
  } catch {
    // resposta não-JSON: devolve o texto, quem chamou decide
  }
  return { status: r.status, dados };
}

export type SaldoAssinatura = {
  creditos: number | null;
  plano: string | null;
  /** o que dizer na tela */
  resumo: string;
  precisaLogin: boolean;
};

/** Saldo real da assinatura. Esta consulta é gratuita. */
export async function saldoDaAssinatura(): Promise<SaldoAssinatura> {
  const c = await ler();
  if (!c) {
    return {
      creditos: null,
      plano: null,
      resumo:
        "Assinatura não conectada. Rode `higgsfield auth login` e depois `npm run hf:adotar`.",
      precisaLogin: true,
    };
  }

  const { status, dados } = await chamar("/developer/v2alpha/account/balance");
  if (status === 0 || status === 401) {
    return {
      creditos: null,
      plano: null,
      resumo: c.erro
        ? `${c.erro} Faça o login de novo na máquina com navegador.`
        : "A Higgsfield recusou o token da assinatura. Faça o login de novo.",
      precisaLogin: true,
    };
  }
  if (status !== 200) {
    return {
      creditos: null,
      plano: null,
      resumo: `A Higgsfield respondeu ${status} ao consultar o saldo.`,
      precisaLogin: false,
    };
  }

  const d = (dados ?? {}) as Record<string, unknown>;
  const bruto = d.credits ?? d.balance ?? d.amount;
  const creditos = typeof bruto === "number" ? bruto : Number(bruto);
  const plano =
    typeof d.subscription_plan_type === "string"
      ? d.subscription_plan_type
      : typeof d.plan === "string"
        ? d.plan
        : null;

  return {
    creditos: Number.isFinite(creditos) ? creditos : null,
    plano,
    resumo: Number.isFinite(creditos)
      ? `${creditos} créditos${plano ? ` no plano ${plano}` : ""}.`
      : "Conectado, mas a resposta de saldo veio num formato não previsto.",
    precisaLogin: false,
  };
}

export type ResultadoJob =
  | { ok: true; urls: string[] }
  | { ok: false; erro: string; precisaLogin?: boolean };

/**
 * Cria um job e espera o resultado.
 *
 * `jobType` é o nome do modelo como a Higgsfield o chama
 * (`nano_banana_pro_unlimited`, por exemplo). Os `params` vão como a CLI manda:
 * `higgsfield model get <job_type>` lista o que cada modelo aceita.
 */
export async function gerarPelaAssinatura(
  jobType: string,
  params: Record<string, unknown>,
  opcoes: { tipo?: "images" | "videos"; timeoutMs?: number } = {},
): Promise<ResultadoJob> {
  const tipo = opcoes.tipo ?? "images";
  const limite = opcoes.timeoutMs ?? 180_000;

  const criado = await chamar(`/developer/v2alpha/${tipo}`, {
    method: "POST",
    body: { job_type: jobType, params },
  });

  if (criado.status === 0) {
    return { ok: false, erro: "assinatura não conectada", precisaLogin: true };
  }
  if (criado.status === 401) {
    return { ok: false, erro: "token da assinatura recusado", precisaLogin: true };
  }
  if (criado.status >= 400) {
    return {
      ok: false,
      erro: `a Higgsfield recusou o pedido (${criado.status}): ${String(
        typeof criado.dados === "string" ? criado.dados : JSON.stringify(criado.dados),
      ).slice(0, 300)}`,
    };
  }

  const d = (criado.dados ?? {}) as Record<string, unknown>;
  const jobId =
    (typeof d.id === "string" && d.id) ||
    (typeof d.job_id === "string" && d.job_id) ||
    (Array.isArray(d.jobs) && typeof (d.jobs[0] as { id?: string })?.id === "string"
      ? (d.jobs[0] as { id: string }).id
      : null);

  if (!jobId) {
    return { ok: false, erro: "a Higgsfield aceitou o pedido mas não devolveu id de job" };
  }

  const fim = Date.now() + limite;
  while (Date.now() < fim) {
    await new Promise((r) => setTimeout(r, 3000));
    const j = await chamar(`/developer/v2alpha/jobs/${jobId}`);
    if (j.status !== 200) continue;
    const job = (j.dados ?? {}) as Record<string, unknown>;
    const status = String(job.status ?? "").toLowerCase();

    if (status === "completed" || status === "succeeded" || status === "success") {
      const urls = extrairUrls(job);
      return urls.length
        ? { ok: true, urls }
        : { ok: false, erro: "job terminou sem mídia na resposta" };
    }
    if (status === "failed" || status === "canceled" || status === "cancelled") {
      const motivo = typeof job.error === "string" ? job.error : status;
      return { ok: false, erro: `o job falhou: ${motivo}` };
    }
  }

  return { ok: false, erro: `o job não terminou em ${Math.round(limite / 1000)}s` };
}

/** procura URLs de mídia na resposta do job, sem assumir um formato só */
function extrairUrls(job: Record<string, unknown>): string[] {
  const achadas: string[] = [];
  const visitar = (v: unknown, prof = 0) => {
    if (prof > 5 || achadas.length >= 10) return;
    if (typeof v === "string") {
      if (/^https?:\/\//.test(v) && /\.(png|jpe?g|webp|mp4|mov|gif)/i.test(v)) achadas.push(v);
      return;
    }
    if (Array.isArray(v)) {
      for (const x of v) visitar(x, prof + 1);
      return;
    }
    if (v && typeof v === "object") {
      for (const x of Object.values(v)) visitar(x, prof + 1);
    }
  };
  visitar(job.results ?? job.result ?? job.output ?? job.media ?? job);
  return [...new Set(achadas)];
}
