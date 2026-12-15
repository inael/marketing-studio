import { sql } from "./db";
import { getAiConfig, getSettings } from "./settings";
import { chatJson } from "./llm";
import { logUsage } from "./usage";
import { getBrandById } from "./brands";
import { contextoDaMarca } from "./dossie";
import { iaPausadaPara } from "./ia-guarda";
import { gerarImagem } from "./imagem";
import { atualizarCena, cenasDoPost, gravarRoteiro } from "./cenas";
import { promptComPersonagem } from "./influencers";
import { listInfluencers } from "./influencers";
import { padraoDoPilar, trechoDoPadraoVisual } from "./referencias";
import { nomeDoPilar } from "./pilares";

/**
 * O roteiro de um card de stories: a ideia quebrada em cenas.
 *
 * Isto existia numa tela avulsa que não pertencia a post nenhum: a pessoa
 * escrevia a ideia, via as cenas, gerava o vídeo e o que entrava no sistema era
 * o vídeo pronto. O roteiro morria com a aba. Agora o roteiro é do card, e é
 * isso que permite aprovar o roteiro antes de gastar vídeo e devolver uma cena
 * específica em vez de refazer tudo.
 *
 * A duração alvo entra no prompt porque 15 segundos e 30 segundos se escrevem
 * diferente: o número de cenas e o tamanho de cada fala saem dela, não de um
 * palpite do modelo.
 */

/** quantas cenas cabem na duração: ~4 segundos por cena, entre 2 e 8 */
export function cenasParaDuracao(segundos: number): number {
  return Math.min(Math.max(Math.round(segundos / 4), 2), 8);
}

type LinhaRoteiro = {
  brand_id: string;
  tipo: string;
  assunto: string | null;
  justificativa: string | null;
  legenda: string | null;
  duracao_alvo: number | null;
};

export async function escreverRoteiro(
  postId: string,
  opcoes: { segundos?: number; cenas?: number } = {}
): Promise<{ ok: true; cenas: number } | { ok: false; error: string }> {
  const [p] = await sql<LinhaRoteiro[]>`
    select brand_id, tipo, assunto, justificativa, legenda, duracao_alvo
    from posts where id = ${postId} and deleted_at is null`;
  if (!p) return { ok: false, error: "o card não existe mais" };
  if (p.tipo !== "reel" && p.tipo !== "story") {
    return { ok: false, error: "roteiro é só para story e reel: este card é de feed" };
  }

  const brand = await getBrandById(p.brand_id);
  if (!brand) return { ok: false, error: "marca do card não encontrada" };
  // a mesma trava de todo agente: marca com IA pausada não gasta crédito
  const pausada = await iaPausadaPara(brand.id);
  if (pausada) return { ok: false, error: pausada };

  const s = await getSettings();
  const cfg = await getAiConfig(s);
  if (!cfg) return { ok: false, error: "IA de texto não configurada: preencha o provedor em Config" };

  const segundos = opcoes.segundos ?? p.duracao_alvo ?? (p.tipo === "story" ? 15 : 30);
  const n = opcoes.cenas ?? cenasParaDuracao(segundos);

  const pauta = [p.assunto?.trim(), p.justificativa?.trim(), p.legenda?.trim()]
    .filter(Boolean)
    .join(" — ");
  if (!pauta) {
    return { ok: false, error: "o card chegou no roteiro sem assunto: escreva a pauta antes" };
  }

  // O personagem da marca, quando há: é o que faz a sequência inteira ter o
  // mesmo rosto em vez de uma pessoa diferente por cena, que é o tell mais
  // óbvio de vídeo feito por máquina.
  const influencers = await listInfluencers(brand.id);
  const personagem = influencers.find((i) => i.ativo) ?? null;

  const sys =
    `Você é diretor de conteúdo da marca, escrevendo um roteiro para vídeo vertical ` +
    `(${p.tipo === "story" ? "story" : "reel"} de Instagram).\n\n${contextoDaMarca(brand)}\n\n` +
    `Quebre a ideia em exatamente ${n} cenas, para um vídeo de cerca de ${segundos} segundos. ` +
    (personagem
      ? `Todas as cenas mostram a mesma pessoa: ${personagem.nome}. Descreva a aparência dela do ` +
        `mesmo jeito em toda cena, senão o rosto muda de uma para a outra.\n`
      : "") +
    `Cada cena tem três partes, e elas respondem a perguntas diferentes:\n` +
    `- "cena": o que se VÊ. Enquadramento, luz, o que está em quadro. É o prompt da imagem.\n` +
    `- "narracao": o que se OUVE, em português do Brasil. Fala curta, do tamanho que caiba em ` +
    `cerca de ${Math.max(2, Math.round(segundos / n))} segundos.\n` +
    `- "movimento": o que a CÂMERA faz, em inglês e curto (ex: slow zoom in, handheld pan left).\n\n` +
    `A primeira cena é o gancho: tem de prender em dois segundos. A última tem a chamada.\n` +
    `Nunca use travessão. Responda SOMENTE em JSON: ` +
    `{"cenas":[{"titulo":"...","cena":"...","narracao":"...","movimento":"...","segundos":0}]}`;

  const user = `Ideia desta peça: ${pauta}`;

  const r = await chatJson(cfg, cfg.model, sys, user, { temperature: 0.8, maxTokens: 1600 });
  if (r.erro) return { ok: false, error: r.erro };

  const bruto = (r.parsed as { cenas?: unknown })?.cenas;
  if (!Array.isArray(bruto) || bruto.length === 0) {
    return { ok: false, error: "o modelo não devolveu cenas: tente de novo" };
  }

  const cenas = bruto
    .map((c) => {
      const o = c as Record<string, unknown>;
      const seg = Number(o.segundos);
      return {
        titulo: String(o.titulo ?? "").trim().slice(0, 120),
        cena: String(o.cena ?? "").trim(),
        narracao: String(o.narracao ?? "").trim(),
        movimento: String(o.movimento ?? "").trim(),
        segundos: Number.isFinite(seg) && seg > 0 ? Math.min(Math.round(seg), 60) : null,
      };
    })
    // cena sem descrição visual não pode virar quadro nem vídeo: fora
    .filter((c) => c.cena.length > 0);

  if (cenas.length === 0) {
    return { ok: false, error: "as cenas vieram sem descrição visual: tente de novo" };
  }

  await gravarRoteiro(postId, cenas);
  await sql`update posts set duracao_alvo = ${segundos}, updated_at = now() where id = ${postId}`;

  try {
    await logUsage({
      tipo: "descricao",
      brand_id: p.brand_id,
      model: cfg.model,
      persona: "Roteirista",
      prompt_tokens: r.usage.prompt_tokens,
      completion_tokens: r.usage.completion_tokens,
      total_tokens: r.usage.total_tokens,
    });
  } catch {
    // a contabilidade não pode desfazer um roteiro que já está gravado
  }

  return { ok: true, cenas: cenas.length };
}

/**
 * O quadro de uma cena: a prova visual antes de gastar vídeo.
 *
 * Imagem e não vídeo, de propósito. Gerar vídeo de seis cenas para descobrir
 * que a sequência não fecha é o desperdício que o storyboard existe para
 * evitar: a imagem custa uma fração e responde a mesma pergunta sobre
 * enquadramento, luz e continuidade.
 */
export async function gerarQuadroDaCena(
  cenaId: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const [c] = await sql<
    { id: string; post_id: string; cena: string; brand_id: string; tipo: string; pilar: string | null }[]
  >`select c.id, c.post_id, c.cena, p.brand_id, p.tipo, p.pilar
      from post_cena c join posts p on p.id = c.post_id
      where c.id = ${cenaId}`;
  if (!c) return { ok: false, error: "esta cena não existe mais" };
  if (!c.cena.trim()) return { ok: false, error: "a cena está sem descrição visual" };

  const pausada = await iaPausadaPara(c.brand_id);
  if (pausada) return { ok: false, error: pausada };

  // O personagem da marca entra no quadro pelo mesmo motivo que entra no
  // roteiro: sem ele, cada cena sai com um rosto diferente. Quando ele tem um
  // Soul treinado, a identidade vai pelo id e não pela descrição, que é o que
  // faz as seis cenas serem a MESMA pessoa em vez de seis parecidas.
  const influencers = await listInfluencers(c.brand_id);
  const personagem = influencers.find((i) => i.ativo) ?? null;
  const base = personagem ? promptComPersonagem(personagem, c.cena, true) : c.cena;
  const soul = personagem?.soul_id
    ? { id: personagem.soul_id, tipo: personagem.soul_tipo ?? "soul_2" }
    : null;

  // O quadro segue o padrão visual do tipo do post, igual à arte do feed: o
  // storyboard é a prova do que vai ser gravado, e provar com uma estética que
  // não é a da marca não prova nada.
  const padrao = await padraoDoPilar(c.brand_id, c.pilar);
  const prompt = [
    trechoDoPadraoVisual(padrao.refs, padrao.doPilar ? nomeDoPilar(c.pilar) : null),
    base,
  ]
    .filter(Boolean)
    .join(" ");

  // Sem Soul treinado, o retrato do personagem vai como referência de
  // aparência. Só serve ao desvio pelo OpenRouter, que aceita imagem de
  // entrada; a Higgsfield ignora. Não é a mesma pessoa a cada cena, como o
  // Soul garante, mas é melhor que seis desconhecidos.
  const referencias = !soul && personagem?.foto_url ? [personagem.foto_url] : [];

  const r = await gerarImagem(prompt, c.brand_id, "vertical", soul, { referencias });
  if (!r.ok) return { ok: false, error: r.erro };

  // quadro novo volta a ser não conferido: aceitar um quadro e depois trocar a
  // imagem deixaria um "conferido" carimbado em algo que ninguém viu
  await atualizarCena(cenaId, { frame_url: r.url, aceita: false });
  return { ok: true, url: r.url };
}

/**
 * O resumo do roteiro em texto, para a legenda e para a locução.
 *
 * Serve ao card: a legenda de um reel costuma ser a narração costurada, e
 * reescrevê-la à mão depois de aprovar o roteiro é trabalho repetido.
 */
export async function narracaoCosturada(postId: string): Promise<string> {
  const cenas = await cenasDoPost(postId);
  return cenas
    .map((c) => c.narracao.trim())
    .filter(Boolean)
    .join(" ");
}
