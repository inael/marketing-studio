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
import { marcaPublicavel } from "./publicavel-db";
import { resumoDaFalta } from "./publicavel";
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

// A tabela de agentes mudou para `etapas.ts`, que não importa banco nem LLM:
// a tela precisa dela para distinguir "o agente falhou" de "esta etapa não tem
// agente", e não podia arrastar este módulo inteiro para o cliente. Segue
// reexportada aqui para quem já importava daqui.
export { AGENTE_DA_ETAPA, TAREFA_DA_ETAPA, temAgente } from "./etapas";
import { AGENTE_DA_ETAPA } from "./etapas";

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
  const res = { feitos: 0, falhas: 0, esperando: 0, erros: [] as string[] };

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
      const r = await executar(job);
      // espera não queima tentativa: devolve o job à fila como estava, para
      // ele voltar a rodar sozinho quando a marca for conectada
      if (ehEspera(r)) {
        res.esperando++;
        await sql`update post_jobs set estado = 'pendente', erro = ${r.espera},
          tentativas = greatest(tentativas - 1, 0), iniciado_em = null where id = ${job.id}`;
        continue;
      }
      const erro = r.erro;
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

/**
 * Resultado de um job.
 *
 * `espera` existe para separar "não deu certo" de "ainda não dá". Marca sem
 * canal conectado é espera: o job não gastou nada, e vai funcionar assim que
 * alguém conectar a conta. Tratar isso como falha queimaria as três tentativas
 * em 45 minutos e deixaria o card morto para sempre, mesmo depois de o
 * problema ser resolvido.
 */
type ResultadoJob = { erro: string | null } | { espera: string };

function ehEspera(r: ResultadoJob): r is { espera: string } {
  return "espera" in r;
}

async function executar(job: Job): Promise<ResultadoJob> {
  if (job.etapa === "redacao") return escreverLegenda(job.post_id);
  if (job.etapa === "design") return { erro: await gerarArte(job.post_id) };
  if (job.etapa === "roteiro") return rodarRoteiro(job.post_id);
  if (job.etapa === "storyboard") return rodarStoryboard(job.post_id);
  return { erro: `não existe agente para a etapa ${job.etapa}` };
}

/**
 * O Roteirista: quebra a ideia em cenas quando o card entra na etapa.
 *
 * Não reescreve o que já existe. Um card que volta para o Roteiro depois de ser
 * devolvido traz uma orientação escrita, e apagar o roteiro para gerar outro às
 * cegas jogaria fora justamente o trabalho que a orientação manda corrigir.
 * Quem quer o texto novo pede pelo botão do card.
 */
async function rodarRoteiro(postId: string): Promise<ResultadoJob> {
  const { escreverRoteiro } = await import("./roteiro");
  const { cenasDoPost } = await import("./cenas");
  if ((await cenasDoPost(postId)).length > 0) return { erro: null };
  const r = await escreverRoteiro(postId);
  return r.ok ? { erro: null } : { erro: r.error };
}

/**
 * O Diretor de cena: desenha o quadro de cada cena que ainda não tem.
 *
 * Uma imagem por cena, e por isso o teto: um roteiro de oito cenas são oito
 * gerações, e o cron tem 300 segundos para tudo, publicação incluída. As que
 * sobrarem saem na varredura seguinte, e o card mostra quantas faltam.
 *
 * Erro de uma cena não derruba as outras: cinco quadros prontos e um faltando é
 * um storyboard que dá para olhar e decidir sobre, muito melhor que nenhum.
 */
async function rodarStoryboard(postId: string, teto = 4): Promise<ResultadoJob> {
  const { cenasDoPost } = await import("./cenas");
  const { gerarQuadroDaCena } = await import("./roteiro");
  const cenas = await cenasDoPost(postId);
  if (cenas.length === 0) return { espera: "sem roteiro ainda: o Roteirista precisa passar antes" };

  const faltando = cenas.filter((c) => !c.frame_url);
  if (faltando.length === 0) return { erro: null };

  const erros: string[] = [];
  for (const c of faltando.slice(0, teto)) {
    const r = await gerarQuadroDaCena(c.id);
    if (!r.ok) erros.push(`cena ${c.ordem}: ${r.error}`);
  }
  // sobrou cena para a próxima rodada: é espera, não falha, senão o card
  // apareceria vermelho no meio de um trabalho que está andando bem
  const restam = faltando.length - teto;
  if (erros.length > 0) return { erro: erros.join("; ") };
  if (restam > 0) return { espera: `${restam} cena(s) na próxima rodada` };
  return { erro: null };
}

type LinhaPost = {
  brand_id: string;
  legenda: string;
  assunto: string | null;
  justificativa: string | null;
  tipo: string;
};

async function escreverLegenda(postId: string): Promise<ResultadoJob> {
  const linhas = await sql<LinhaPost[]>`
    select brand_id, legenda, assunto, justificativa, tipo from posts where id = ${postId}`;
  const p = linhas[0];
  if (!p) return { erro: "o post sumiu antes de o agente começar" };

  // já escrita (por alguém ou por uma rodada anterior): não gasta de novo
  if ((p.legenda ?? "").trim().length >= 40) return { erro: null };

  const s = await getSettings();
  const cfg = await getAiConfig(s);
  if (!cfg) return { erro: "IA de texto não configurada: preencha o provedor em Config" };

  const brand = await getBrandById(p.brand_id);
  if (!brand) return { erro: "marca do post não encontrada" };

  // Trava da spec R2 também aqui: a fila roda no cron, sem ninguém olhando, e
  // é onde o crédito escorre em silêncio. O job falha com o motivo em vez de
  // escrever uma legenda que não tem por onde sair.
  const pode = await marcaPublicavel(p.brand_id);
  if (!pode.ok) return { espera: `marca sem canal para publicar: ${resumoDaFalta(pode)}` };

  const pauta = [p.assunto?.trim(), p.justificativa?.trim()].filter(Boolean).join(" — ");
  if (!pauta) return { erro: "o card chegou na redação sem assunto: escreva a pauta antes" };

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
  if (r.erro) return { erro: r.erro };

  const legenda = String((r.parsed as { legenda?: unknown })?.legenda ?? "").trim();
  if (legenda.length < 40) return { erro: "o modelo devolveu uma legenda curta demais para publicar" };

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
  return { erro: null };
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
