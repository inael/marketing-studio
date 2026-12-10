import { sql } from "./db";
import { getBrandById, updateBrand } from "./brands";
import { listAnalysts } from "./personas";
import { getAiConfig, getAiConfigReserva } from "./settings";
import { chatJson } from "./llm";
import { logUsage } from "./usage";
import { iaPausadaPara } from "./ia-guarda";

/** cargo de quem assina a análise; fica junto do nome em toda a tela */
export const CARGO_ANALISE = "Analista de Inteligência Competitiva";

export type Concorrente = {
  nome: string;
  site: string | null;
  instagram: string | null;
  escopo: "nacional" | "local";
  forte: string;
  fraco: string;
  /** o quanto o analista confia no item; "baixa" aparece marcado na tela */
  confianca: "alta" | "media" | "baixa";
  /** preenchido depois, fora do modelo: o domínio respondeu? */
  siteOk?: boolean | null;
};

export type AnaliseMercado = {
  resumo: string;
  cidade: string | null;
  maisForte: { nome: string; porque: string } | null;
  concorrentes: Concorrente[];
  posicionamento: { frase: string; ondeAtacar: string[]; ondeNaoBrigar: string[] };
  /** quantos o analista citou mas não sobreviveram à checagem de domínio */
  descartados?: number;
};

export type AnaliseSalva = {
  id: string;
  brand_id: string;
  assinado_por: string;
  cargo: string;
  modelo: string | null;
  cidade: string | null;
  dados: AnaliseMercado;
  created_at: string;
};

export async function ultimaAnalise(brandId: string): Promise<AnaliseSalva | null> {
  const [a] = await sql<AnaliseSalva[]>`
    select * from analises_mercado where brand_id = ${brandId}
    order by created_at desc limit 1`;
  return a ?? null;
}

/**
 * Texto visível da home, sem marcação.
 *
 * O site é a única fonte de verdade que temos sobre a marca — tom de voz da
 * marca e tabela de produtos não dizem em que mercado ela briga. Script, style
 * e comentários saem antes porque enchiam o prompt de ruído.
 */
export async function textoDoSite(url: string): Promise<string> {
  try {
    const alvo = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    const r = await fetch(alvo, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketingStudio/1.0)" } });
    if (!r.ok) return "";
    const html = await r.text();

    // Título e meta vêm primeiro de propósito. Site feito em React entrega um
    // HTML quase vazio (itbooster.com.br devolveu 68 caracteres de corpo), e o
    // que sobrevive é justamente o <title> e as metas de compartilhamento.
    const pegar = (re: RegExp) => html.match(re)?.[1]?.trim() ?? "";
    const cabeca = [
      pegar(/<title[^>]*>([\s\S]*?)<\/title>/i),
      pegar(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i),
      pegar(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)/i),
      pegar(/<meta[^>]+name=["']keywords["'][^>]+content=["']([^"']+)/i),
    ]
      .filter(Boolean)
      .join(". ");

    const corpo = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    return `${cabeca}\n\n${corpo}`.trim().slice(0, 6000);
  } catch {
    return "";
  }
}

/** o domínio existe e responde? corta boa parte do concorrente inventado */
async function dominioResponde(site: string | null): Promise<boolean | null> {
  if (!site) return null;
  const alvo = /^https?:\/\//i.test(site) ? site : `https://${site}`;
  try {
    const r = await fetch(alvo, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(8000) });
    return r.ok;
  } catch {
    return false;
  }
}

const texto = (v: unknown, max = 400): string => String(v ?? "").trim().slice(0, max);
const umDe = <T extends string>(v: unknown, opcoes: readonly T[], padrao: T): T =>
  (opcoes as readonly string[]).includes(String(v)) ? (v as T) : padrao;

function normalizar(bruto: unknown): AnaliseMercado | null {
  const o = bruto as Record<string, unknown> | null;
  if (!o) return null;
  const lista = Array.isArray(o.concorrentes) ? o.concorrentes : [];
  const concorrentes: Concorrente[] = lista
    .map((c) => {
      const x = c as Record<string, unknown>;
      const nome = texto(x.nome, 80);
      if (!nome) return null;
      return {
        nome,
        site: texto(x.site, 120) || null,
        instagram: texto(x.instagram, 60).replace(/^@+/, "") || null,
        escopo: umDe(x.escopo, ["nacional", "local"] as const, "nacional"),
        forte: texto(x.forte),
        fraco: texto(x.fraco),
        confianca: umDe(x.confianca, ["alta", "media", "baixa"] as const, "baixa"),
      } satisfies Concorrente;
    })
    .filter((c): c is Concorrente => c !== null)
    .slice(0, 12);

  if (concorrentes.length === 0) return null;

  const pos = (o.posicionamento ?? {}) as Record<string, unknown>;
  const linhas = (v: unknown) =>
    (Array.isArray(v) ? v : []).map((x) => texto(x, 160)).filter(Boolean).slice(0, 5);
  const forte = (o.mais_forte ?? o.maisForte) as Record<string, unknown> | undefined;

  return {
    resumo: texto(o.resumo, 600),
    cidade: texto(o.cidade, 80) || null,
    maisForte: forte?.nome ? { nome: texto(forte.nome, 80), porque: texto(forte.porque) } : null,
    concorrentes,
    posicionamento: {
      frase: texto(pos.frase, 400),
      ondeAtacar: linhas(pos.onde_atacar ?? pos.ondeAtacar),
      ondeNaoBrigar: linhas(pos.onde_nao_brigar ?? pos.ondeNaoBrigar),
    },
  };
}

/**
 * Mapeia o mercado da marca e devolve o relatório assinado.
 *
 * Honestidade sobre o método: não há busca na web aqui. O analista parte do
 * texto do site e do que o modelo conhece do mercado, então concorrente local
 * é o campo mais sujeito a invenção. Por isso cada item vem com um nível de
 * confiança declarado e, em seguida, o domínio é testado de verdade — o que
 * não responde aparece marcado na tela em vez de passar por fato.
 */
export async function analisarMercado(
  brandId: string
): Promise<{ ok: true; analise: AnaliseSalva } | { ok: false; error: string }> {
  const brand = await getBrandById(brandId);
  if (!brand) return { ok: false, error: "marca não encontrada" };
  if (!brand.site_url?.trim()) {
    return { ok: false, error: "cadastre o site da marca primeiro: a análise parte dele" };
  }
  const pausada = await iaPausadaPara(brand.id);
  if (pausada) return { ok: false, error: pausada };

  const cfg = (await getAiConfig()) ?? (await getAiConfigReserva());
  if (!cfg) return { ok: false, error: "nenhuma IA de texto configurada em /config" };

  // quem assina: o analista de pesquisa do time, se houver um ativo
  const analistas = await listAnalysts();
  const autor =
    analistas.find((a) => /tend|pesquisa|dados|fonte/i.test(a.skills ?? "")) ?? analistas[0] ?? null;
  const nomeAutor = autor?.nome ?? "Equipe de inteligência";
  const modelo = autor?.modelo || cfg.model;

  const corpo = await textoDoSite(brand.site_url);
  const cidadeConhecida = brand.cidade ?? null;

  const sys = `Você é ${nomeAutor}, ${CARGO_ANALISE} da ${brand.nome}. Monte um mapa de concorrência a partir do site e do que você conhece do mercado brasileiro.

REGRAS
- Liste 5 concorrentes NACIONAIS (escopo "nacional") e 5 da MESMA CIDADE da marca (escopo "local"). Se não souber 5 locais de verdade, traga menos: inventar nome é pior que a lista curta.
- Em "confianca" seja honesto por item: "alta" só para empresa que você reconhece com certeza; "baixa" quando for palpite.
- "forte" e "fraco": uma frase objetiva cada, sobre o que dá vantagem e onde o concorrente deixa espaço.
- "mais_forte": o líder do conjunto e por quê, em uma frase.
- "posicionamento": como a ${brand.nome} deve se colocar diante disso. "onde_atacar" = brechas reais dos concorrentes; "onde_nao_brigar" = disputas que ela perde hoje.
- "cidade": a cidade da marca${cidadeConhecida ? ` (já sabemos: ${cidadeConhecida})` : ", deduzida do site (rodapé, endereço, DDD); null se não der"}.
- Português do Brasil, sem travessão, sem elogio vazio.

Responda SOMENTE JSON:
{"resumo":"","cidade":"","mais_forte":{"nome":"","porque":""},"concorrentes":[{"nome":"","site":"","instagram":"","escopo":"nacional|local","forte":"","fraco":"","confianca":"alta|media|baixa"}],"posicionamento":{"frase":"","onde_atacar":["",""],"onde_nao_brigar":["",""]}}`;

  const user = `MARCA: ${brand.nome}
SITE: ${brand.site_url}
TOM DE VOZ: ${brand.tom_voz || "não informado"}
${cidadeConhecida ? `CIDADE: ${cidadeConhecida}\n` : ""}
TEXTO DO SITE:
${corpo || "(não consegui ler o site; use só o que souber da marca pelo domínio)"}`;

  const { parsed, usage, erro } = await chatJson(cfg, modelo, sys, user, {
    temperature: 0.4,
    maxTokens: 2600,
  });
  await logUsage({ persona: nomeAutor, tipo: "insight", model: modelo, brand_id: brand.id, ...usage });

  const analise = normalizar(parsed);
  if (!analise) return { ok: false, error: erro ?? "o modelo não devolveu uma análise utilizável" };

  // Verificação real, fora do modelo: o site de cada concorrente responde?
  //
  // Vale o custo. Na primeira rodada, 6 dos 10 domínios não existiam, inclusive
  // um "HubSpot Brasil" com endereço inventado. O que o analista deu como
  // palpite E tem domínio morto é descartado aqui: é o retrato do nome
  // inventado, e uma lista curta vale mais que uma cheia de fantasma. O que ele
  // deu como certo fica, marcado, porque empresa real às vezes muda de domínio.
  const conferidos = await Promise.all(
    analise.concorrentes.map(async (c) => ({ ...c, siteOk: await dominioResponde(c.site) }))
  );
  analise.concorrentes = conferidos.filter((c) => !(c.confianca === "baixa" && c.siteOk === false));
  analise.descartados = conferidos.length - analise.concorrentes.length;

  if (analise.cidade && !cidadeConhecida) {
    await updateBrand(brand.id, { cidade: analise.cidade });
  }

  const [salva] = await sql<AnaliseSalva[]>`
    insert into analises_mercado (brand_id, assinado_por, cargo, modelo, cidade, dados)
    values (${brand.id}, ${nomeAutor}, ${CARGO_ANALISE}, ${modelo}, ${analise.cidade},
            ${sql.json(analise as never)})
    returning *`;
  return { ok: true, analise: salva };
}
