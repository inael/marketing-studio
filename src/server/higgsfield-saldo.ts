// O estado da conta de API da Higgsfield, para a tela.
//
// A API NÃO tem endpoint de saldo: a referência só expõe status, cancelar e
// excluir requisição. Então não dá para mostrar um número de créditos, e
// inventar um seria pior que não mostrar nada.
//
// O que dá para saber de verdade, e é o que esta tela mostra:
//
//   1. a chave é válida?        /estimate responde 200 (gratuito)
//   2. quanto custa uma imagem? o próprio /estimate, por conta
//   3. tem saldo?               só a tentativa de gerar responde, então o
//                               último `not_enough_credits` fica gravado
//
// O item 3 é a parte honesta: em vez de adivinhar, o app lembra do último
// "sem saldo" que a Higgsfield devolveu e diz desde quando. Some sozinho na
// primeira geração que der certo.

import { sql } from "./db";
import { getHiggsfield } from "./settings";

const CHAVE_SEM_SALDO = "higgsfield_sem_saldo_desde";

export type EstadoApi = {
  configurado: boolean;
  chaveValida: boolean;
  /** US$ por imagem, conforme a própria conta */
  custoPorImagem: string | null;
  creditoPorImagem: string | null;
  /** quando a Higgsfield recusou por falta de saldo, se recusou */
  semSaldoDesde: string | null;
  modelo: string | null;
  /** o que dizer na tela */
  resumo: string;
  onde: string | null;
};

/** grava que a API recusou por falta de saldo (chamado quando o erro acontece) */
export async function marcarSemSaldo(): Promise<void> {
  try {
    await sql`
      insert into app_settings (key, value) values (${CHAVE_SEM_SALDO}, ${new Date().toISOString()})
      on conflict (key) do update set value = excluded.value`;
  } catch {
    // registrar o diagnóstico nunca pode derrubar a geração
  }
}

/** apaga a marca: uma geração deu certo, logo há saldo */
export async function limparSemSaldo(): Promise<void> {
  try {
    await sql`delete from app_settings where key = ${CHAVE_SEM_SALDO}`;
  } catch {
    // idem
  }
}

async function lerSemSaldo(): Promise<string | null> {
  try {
    const [l] = await sql<{ value: string }[]>`
      select value from app_settings where key = ${CHAVE_SEM_SALDO}`;
    return l?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * Consulta o estado. Usa /estimate, que é gratuito: pode ser chamado toda vez
 * que a tela abrir sem custo nenhum.
 */
export async function estadoDaApi(): Promise<EstadoApi> {
  const cfg = await getHiggsfield();
  if (!cfg) {
    return {
      configurado: false,
      chaveValida: false,
      custoPorImagem: null,
      creditoPorImagem: null,
      semSaldoDesde: null,
      modelo: null,
      resumo: "Higgsfield não configurado: preencha a chave e o segredo em Config.",
      onde: "/config",
    };
  }

  const semSaldoDesde = await lerSemSaldo();
  const modelo = cfg.model;

  let chaveValida = false;
  let custoPorImagem: string | null = null;
  let creditoPorImagem: string | null = null;

  try {
    const r = await fetch(`https://api.higgsfield.ai/estimate/${modelo}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${cfg.apiKey}:${cfg.apiSecret}`,
      },
      body: JSON.stringify({ prompt: "estimativa de custo" }),
    });
    if (r.ok) {
      const d = (await r.json()) as { usd?: string; credits?: string };
      chaveValida = true;
      custoPorImagem = d.usd ?? null;
      creditoPorImagem = d.credits ?? null;
    } else if (r.status === 401) {
      chaveValida = false;
    } else {
      // 400 por payload é resposta de chave válida: autenticou e reclamou do corpo
      chaveValida = r.status !== 403;
    }
  } catch {
    // sem rede: não dá para afirmar nada sobre a chave
  }

  const resumo = !chaveValida
    ? "A Higgsfield recusou a chave. Confira a chave e o segredo em Config."
    : semSaldoDesde
      ? "Sem saldo na conta de API. O crédito do app web e os modelos ilimitados não valem aqui."
      : "Chave válida. O saldo só aparece quando uma geração é tentada: a API não expõe esse número.";

  return {
    configurado: true,
    chaveValida,
    custoPorImagem,
    creditoPorImagem,
    semSaldoDesde,
    modelo,
    resumo,
    onde: semSaldoDesde || !chaveValida ? "https://cloud.higgsfield.ai" : null,
  };
}
