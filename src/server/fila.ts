// A fila dos agentes: o que faz a etapa deixar de ser um rótulo.
//
// Antes, mover um card para Redação não acionava ninguém. O card ficava ali e
// quem olhava o quadro não tinha como distinguir "o agente está escrevendo" de
// "este card foi esquecido". Agora a entrada numa etapa com agente cria um job,
// o runner o executa, e a tela lê o estado real: pendente, rodando, feito ou
// falhou com o motivo.
//
// Só entram aqui as etapas em que a máquina tem de fato o que fazer. Revisão e
// aprovação continuam sendo de gente: enfileirar um agente nelas seria fingir
// que a decisão foi tomada.

import { sql } from "./db";
import { getAiConfig, getSettings } from "./settings";
import { chatJson } from "./llm";
import { getBrandById } from "./brands";
import { contextoDaMarca } from "./dossie";
import { logUsage } from "./usage";
import type { Etapa } from "./etapas";

export type EstadoJob = "pendente" | "rodando" | "feito" | "falhou";

export type Job = {
  id: number;
  post_id: string;
  etapa: string;
  agente: string;
  estado: EstadoJob;
  erro: string | null;
  tentativas: number;
  criado_em: string;
  iniciado_em: string | null;
  terminado_em: string | null;
};

/** quem trabalha em cada etapa automatizável; etapa fora daqui é de gente */
export const AGENTE_DA_ETAPA: Partial<Record<Etapa, string>> = {
  redacao: "Estrategista editorial",
  design: "Designer",
};

/** o que o agente daquela etapa vai fazer, em uma linha, para a tela */
export const TAREFA_DA_ETAPA: Partial<Record<Etapa, string>> = {
  redacao: "escrevendo a legenda",
  design: "gerando a arte",
};

export function temAgente(etapa: Etapa): boolean {
  return Boolean(AGENTE_DA_ETAPA[etapa]);
}

/**
 * Cria o job da etapa, se houver agente para ela.
 *
 * O índice único parcial do banco garante que um card não acumule dois jobs
 * abertos para a mesma etapa; aqui o conflito é silenciado de propósito, porque
 * reenfileirar é um não-evento, não um erro que deva derrubar a troca de etapa.
 */
export async function enfileirar(postId: string, etapa: Etapa): Promise<void> {
  const agente = AGENTE_DA_ETAPA[etapa];
  if (!agente) return;
  try {
    await sql`
      insert into post_jobs (post_id, etapa, agente, estado)
      values (${postId}, ${etapa}, ${agente}, 'pendente')
      on conflict do nothing`;
  } catch {
    // a fila não pode impedir o card de andar: sem job o card só fica sem
    // barra de progresso, o que é bem melhor que travar a operação
  }
}

/** o job mais recente de cada card, para a tela do workflow */
export async function jobsDosCards(postIds: string[]): Promise<Map<string, Job>> {
  const mapa = new Map<string, Job>();
  if (postIds.length === 0) return mapa;
  try {
    const linhas = await sql<Job[]>`
      select distinct on (post_id) id, post_id, etapa, agente, estado, erro, tentativas,
             criado_em, iniciado_em, terminado_em
      from post_jobs
      where post_id = any(${postIds})
      order by post_id, criado_em desc`;
    for (const l of linhas) mapa.set(l.post_id, l);
  } catch {
    // antes da migração 0018 a tabela não existe; a tela só não mostra a barra
  }
  return mapa;
}

/** todos os jobs de um card, do mais antigo para o mais novo (histórico) */
export async function jobsDoCard(postId: string): Promise<Job[]> {
  try {
    return await sql<Job[]>`
      select id, post_id, etapa, agente, estado, erro, tentativas,
             criado_em, iniciado_em, terminado_em
      from post_jobs where post_id = ${postId} order by criado_em asc`;
  } catch {
    return [];
  }
}

const MAX_TENTATIVAS = 3;

/**
 * Executa os jobs pendentes. Roda no cron, junto do ciclo de publicação.
 *
 * Pega um job por vez com `for update skip locked` para que duas execuções
 * simultâneas do cron não escrevam a mesma legenda duas vezes (e não cobrem
 * duas vezes pela mesma geração).
 */
export async function rodarJobsPendentes(
  limite = 5
): Promise<{ feitos: number; falhas: number; erros: string[] }> {
  const res = { feitos: 0, falhas: 0, erros: [] as string[] };

  for (let i = 0; i < limite; i++) {
    let job: Job | undefined;
    try {
      const pegos = await sql<Job[]>`
        update post_jobs set estado = 'rodando', iniciado_em = now(),
          tentativas = tentativas + 1
        where id = (
          select id from post_jobs
          where estado = 'pendente' and tentativas < ${MAX_TENTATIVAS}
          order by criado_em asc
          for update skip locked
          limit 1
        )
        returning id, post_id, etapa, agente, estado, erro, tentativas,
                  criado_em, iniciado_em, terminado_em`;
      job = pegos[0];
    } catch (e) {
      res.erros.push(`fila indisponível: ${(e as Error).message}`);
      break;
    }
    if (!job) break;

    try {
      const erro = await executar(job);
      if (erro) {
        res.falhas++;
        res.erros.push(`${job.etapa}: ${erro}`);
        // esgotadas as tentativas o job para de voltar para a fila; antes
        // disso ele volta a pendente para o cron seguinte tentar de novo
        const final = job.tentativas >= MAX_TENTATIVAS ? "falhou" : "pendente";
        await sql`update post_jobs set estado = ${final}, erro = ${erro},
          terminado_em = ${final === "falhou" ? sql`now()` : null} where id = ${job.id}`;
      } else {
        res.feitos++;
        await sql`update post_jobs set estado = 'feito', erro = null, terminado_em = now()
          where id = ${job.id}`;
      }
    } catch (e) {
      res.falhas++;
      const msg = (e as Error).message;
      res.erros.push(`${job.etapa}: ${msg}`);
      await sql`update post_jobs set estado = 'falhou', erro = ${msg}, terminado_em = now()
        where id = ${job.id}`;
    }
  }
  return res;
}

/** devolve a mensagem de erro, ou null quando deu certo */
async function executar(job: Job): Promise<string | null> {
  if (job.etapa === "redacao") return escreverLegenda(job.post_id);
  if (job.etapa === "design") return gerarArte(job.post_id);
  return `não existe agente para a etapa ${job.etapa}`;
}

type LinhaPost = {
  brand_id: string;
  legenda: string;
  assunto: string | null;
  justificativa: string | null;
  tipo: string;
};

async function escreverLegenda(postId: string): Promise<string | null> {
  const linhas = await sql<LinhaPost[]>`
    select brand_id, legenda, assunto, justificativa, tipo from posts where id = ${postId}`;
  const p = linhas[0];
  if (!p) return "o post sumiu antes de o agente começar";

  // já escrita (por alguém ou por uma rodada anterior): não gasta de novo
  if ((p.legenda ?? "").trim().length >= 40) return null;

  const s = await getSettings();
  const cfg = await getAiConfig(s);
  if (!cfg) return "IA de texto não configurada: preencha o provedor em Config";

  const brand = await getBrandById(p.brand_id);
  if (!brand) return "marca do post não encontrada";

  const pauta = [p.assunto?.trim(), p.justificativa?.trim()].filter(Boolean).join(" — ");
  if (!pauta) return "o card chegou na redação sem assunto: escreva a pauta antes";

  // O que a empresa é entra no prompt. Sem isto o redator escrevia sabendo
  // nome, cor e duas palavras de tom de voz, e saía legenda que serviria para
  // qualquer empresa do mundo.
  const sys =
    `Você é redator de social media desta marca. Escreva legendas de Instagram em ` +
    `português do Brasil.\n\n${contextoDaMarca(brand)}\n\n` +
    `Tamanho: 2 a 3 frases. Regras: no máximo 1 emoji; NÃO inclua hashtags; ` +
    `nunca use travessão; termine com um CTA leve. ` +
    `Responda em JSON: {"legenda": "..."}`;
  const user = `Tipo de post: ${p.tipo}. Pauta: ${pauta}.`;

  const r = await chatJson(cfg, cfg.model, sys, user, { temperature: 0.8, maxTokens: 400 });
  if (r.erro) return r.erro;

  const legenda = String((r.parsed as { legenda?: unknown })?.legenda ?? "").trim();
  if (legenda.length < 40) return "o modelo devolveu uma legenda curta demais para publicar";

  await sql`update posts set legenda = ${legenda}, updated_at = now() where id = ${postId}`;
  try {
    await logUsage({
      tipo: "legenda",
      brand_id: p.brand_id,
      model: cfg.model,
      persona: "Estrategista editorial",
      prompt_tokens: r.usage.prompt_tokens,
      completion_tokens: r.usage.completion_tokens,
      total_tokens: r.usage.total_tokens,
    });
  } catch {
    // a contabilidade não pode desfazer um trabalho que já foi entregue
  }
  return null;
}

async function gerarArte(postId: string): Promise<string | null> {
  const linhas = await sql<{ media: string[] }[]>`select media from posts where id = ${postId}`;
  const p = linhas[0];
  if (!p) return "o post sumiu antes de o agente começar";
  if ((p.media ?? []).length > 0) return null; // já tem arte

  // A geração de imagem depende de saldo no Higgsfield, que hoje está zerado.
  // Em vez de uma barra girando para sempre, o card mostra a falha com o
  // motivo: é o que permite a alguém resolver em vez de esperar.
  return "geração de arte ainda não automatizada nesta etapa: gere a imagem pelo post";
}
