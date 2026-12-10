// Estudar o site da marca e transformar isso em contexto para os agentes.
//
// O problema que isto resolve: o redator e o gerador de imagem recebiam nome,
// cor e um tom de voz de duas palavras. Com isso dá para escrever qualquer
// coisa, e era qualquer coisa que saía. O site da empresa já diz o que ela
// vende, para quem e com que palavras; faltava alguém ler.
//
// O dossiê não é adivinhação enfeitada: o que o site não disser fica em
// branco, e a tela mostra o branco. Preencher lacuna com invenção plausível é
// pior que deixar vazio, porque o agente passa a repetir a invenção em toda
// legenda.

import { sql } from "./db";
import { getBrandById } from "./brands";
import { getAiConfig, getSettings } from "./settings";
import { chatJson } from "./llm";
import { textoDoSite } from "./mercado";
import { logUsage } from "./usage";
import { iaPausadaPara } from "./ia-guarda";

export const CARGO_DOSSIE = "Analista de Marca";

export type Dossie = {
  /** o que a empresa faz, em 2 ou 3 frases */
  descricao: string;
  /** o que ela vende, em itens */
  oferta: string[];
  /** para quem ela vende */
  publico: string;
  /** o que a diferencia de quem faz parecido */
  diferenciais: string[];
  /** palavras que a marca usa e valem repetir */
  termos: string[];
  /** palavras que não combinam com ela */
  evitar: string[];
  /** o que o site não deixou claro, dito às claras */
  lacunas: string[];
};

const VAZIO: Dossie = {
  descricao: "",
  oferta: [],
  publico: "",
  diferenciais: [],
  termos: [],
  evitar: [],
  lacunas: [],
};

function listaDe(v: unknown, max = 8): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => String(x ?? "").trim())
    .filter((x) => x.length > 1)
    .slice(0, max);
}

export type ResultadoEstudo =
  | { ok: true; dossie: Dossie; cargo: string }
  | { ok: false; erro: string };

/**
 * Lê o site da marca e grava o dossiê.
 *
 * Devolve erro em vez de um dossiê vazio quando o site não responde: um
 * dossiê em branco gravado por cima de um bom, porque o site caiu naquele
 * minuto, seria perda silenciosa de trabalho.
 */
export async function estudarSite(brandId: string): Promise<ResultadoEstudo> {
  const brand = await getBrandById(brandId);
  if (!brand) return { ok: false, erro: "marca não encontrada" };
  const pausada = await iaPausadaPara(brand.id);
  if (pausada) return { ok: false, erro: pausada };

  const site = (brand.site_url ?? "").trim();
  if (!site) return { ok: false, erro: "esta marca ainda não tem site cadastrado" };

  const texto = await textoDoSite(site);
  if (texto.trim().length < 60) {
    return {
      ok: false,
      erro:
        `não consegui ler ${site}: o site não respondeu ou devolveu uma página vazia. ` +
        `Sites feitos em React costumam entregar HTML sem conteúdo; nesse caso escreva a descrição à mão.`,
    };
  }

  const s = await getSettings();
  const cfg = await getAiConfig(s);
  if (!cfg) return { ok: false, erro: "IA de texto não configurada: preencha o provedor em Config" };

  const sys =
    `Você é ${CARGO_DOSSIE} e está lendo o site de uma empresa para explicar a ela mesma ` +
    `o que ela comunica. Escreva em português do Brasil, sem travessão. ` +
    `REGRA DURA: use apenas o que estiver no texto do site. Não invente produto, ` +
    `número, prêmio, cidade ou cliente que não esteja escrito lá. ` +
    `O que o site não deixar claro vai no campo "lacunas", em vez de ser preenchido por suposição. ` +
    `Responda só JSON: {"descricao":"2 a 3 frases","oferta":["..."],"publico":"uma frase",` +
    `"diferenciais":["..."],"termos":["palavras que o site usa"],` +
    `"evitar":["palavras que destoam da marca"],"lacunas":["o que o site não diz"]}`;

  const user = `Marca: ${brand.nome}\nSite: ${site}\n\nTexto do site:\n${texto}`;

  const r = await chatJson(cfg, cfg.model, sys, user, { temperature: 0.3, maxTokens: 1200 });
  if (r.erro) return { ok: false, erro: r.erro };

  const p = (r.parsed ?? {}) as Record<string, unknown>;
  const dossie: Dossie = {
    ...VAZIO,
    descricao: String(p.descricao ?? "").trim(),
    oferta: listaDe(p.oferta),
    publico: String(p.publico ?? "").trim(),
    diferenciais: listaDe(p.diferenciais),
    termos: listaDe(p.termos, 12),
    evitar: listaDe(p.evitar),
    lacunas: listaDe(p.lacunas),
  };

  if (dossie.descricao.length < 30) {
    return { ok: false, erro: "o modelo não conseguiu resumir o site em algo aproveitável" };
  }

  await sql`update brands set descricao = ${dossie.descricao}, dossie = ${sql.json(dossie)},
    dossie_em = now(), dossie_fonte = ${site} where id = ${brandId}`;

  try {
    await logUsage({
      tipo: "insight",
      brand_id: brandId,
      model: cfg.model,
      persona: CARGO_DOSSIE,
      prompt_tokens: r.usage.prompt_tokens,
      completion_tokens: r.usage.completion_tokens,
      total_tokens: r.usage.total_tokens,
    });
  } catch {
    // a contabilidade não desfaz um estudo já gravado
  }

  return { ok: true, dossie, cargo: CARGO_DOSSIE };
}

export async function lerDossie(
  brandId: string
): Promise<{ dossie: Dossie | null; quando: string | null; fonte: string | null }> {
  try {
    const l = await sql<{ dossie: Dossie | null; dossie_em: string | null; dossie_fonte: string | null }[]>`
      select dossie, dossie_em, dossie_fonte from brands where id = ${brandId}`;
    return {
      dossie: l[0]?.dossie ?? null,
      quando: l[0]?.dossie_em ?? null,
      fonte: l[0]?.dossie_fonte ?? null,
    };
  } catch {
    return { dossie: null, quando: null, fonte: null };
  }
}

/**
 * O pedaço de prompt que todo agente da marca deve receber.
 *
 * Fica num lugar só para que redator, gerador de imagem e planner não
 * divirjam: três versões do "quem é esta marca" dão três marcas diferentes na
 * mesma conta.
 */
export function contextoDaMarca(b: {
  nome: string;
  site_url?: string | null;
  tom_voz?: string | null;
  descricao?: string | null;
  dossie?: Dossie | null;
}): string {
  const partes = [`Marca: ${b.nome}${b.site_url ? ` (${b.site_url})` : ""}.`];
  if (b.descricao?.trim()) partes.push(`O que a empresa é: ${b.descricao.trim()}`);
  const d = b.dossie;
  if (d?.oferta?.length) partes.push(`O que ela vende: ${d.oferta.join("; ")}.`);
  if (d?.publico?.trim()) partes.push(`Para quem: ${d.publico.trim()}`);
  if (d?.diferenciais?.length) partes.push(`Diferenciais: ${d.diferenciais.join("; ")}.`);
  if (d?.termos?.length) partes.push(`Palavras da casa: ${d.termos.join(", ")}.`);
  if (d?.evitar?.length) partes.push(`Não use: ${d.evitar.join(", ")}.`);
  partes.push(`Tom de voz: ${b.tom_voz || "profissional, claro e direto"}.`);
  return partes.join("\n");
}
