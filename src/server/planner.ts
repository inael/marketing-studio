import type { AiConfig } from "./settings";
import { getBrandById, type Brand } from "./brands";
import { listSources } from "./sources";
import { listAnalysts, type Persona } from "./personas";
import { fetchRss, competitorTopPosts, twitterSignals, twitterTrends, googleTrends, type CompetitorPost, type RssItem } from "./signals";
import { logUsage } from "./usage";
import { chatJson } from "./llm";
import { contextoDaMarca } from "./dossie";

// Núcleo de geração de sugestões, compartilhado entre a rota /api/ai/suggest
// (uso manual, por fonte) e os crons de automação (uso hands-off, ambas).

export type Fonte = "noticia" | "concorrente" | "twitter";

export type Idea = {
  titulo?: string;
  angulo?: string;
  /** a defesa da pauta: por que esse assunto, para esta marca, agora */
  justificativa?: string;
  legenda?: string;
  formato?: string;
  analista?: string;
  hashtags?: string[];
  ref_url?: string | null;
  ref_label?: string | null;
  imagem_prompt?: string | null;
};

export type SuggestResult = {
  noticias: Idea[];
  concorrentes: Idea[];
  twitters: Idea[];
  analysts: { nome: string; modelo: string }[];
  meta: { rss: number; competitors: number; tweets: number; trends: number; warnings: string[] };
};

type CompPost = CompetitorPost & { username: string };
type RawIdea = {
  titulo?: string;
  angulo?: string;
  justificativa?: string;
  legenda?: string;
  formato?: string;
  fonte_idx?: number;
  imagem_prompt?: string;
  hashtags?: string[];
};

/**
 * A conta de Instagram QUE É desta marca. Sem empréstimo.
 *
 * Use quando a resposta representa a identidade da marca: a foto de perfil,
 * o selo de "conectada", os números do próprio perfil. Uma marca sem conta
 * devolve null, e null é a resposta certa: dizer que ela tem conta por existir
 * um token de outra empresa no ambiente é mentira com consequência.
 *
 * Foi exatamente o que aconteceu: todas as marcas ficaram exibindo a foto de
 * @itboosterglobal como se fosse a delas.
 */
export function contaDaMarca(brand: Brand): { igUserId: string; token: string } | null {
  if (brand.ig_user_id && brand.ig_token) return { igUserId: brand.ig_user_id, token: brand.ig_token };
  const p = brand.slug.toUpperCase();
  if (process.env[`META_${p}_IG_USER_ID`] && process.env[`META_${p}_ACCESS_TOKEN`]) {
    return { igUserId: process.env[`META_${p}_IG_USER_ID`]!, token: process.env[`META_${p}_ACCESS_TOKEN`]! };
  }
  return null;
}

/**
 * Um token qualquer que sirva para LER dados públicos de OUTRAS contas
 * (business_discovery: posts de concorrente, perfil de concorrente).
 *
 * Aqui o empréstimo é legítimo e por isso a função tem nome próprio: o token é
 * só a chave da API, e a resposta não fala sobre a marca que o emprestou. O
 * `igUserId` devolvido é o de quem emprestou, e não deve ser usado como
 * identidade de ninguém.
 */
export function tokenParaLeitura(brand: Brand): { igUserId: string; token: string } | null {
  const propria = contaDaMarca(brand);
  if (propria) return propria;
  if (process.env.META_ITBOOSTER_IG_USER_ID && process.env.META_ITBOOSTER_ACCESS_TOKEN) {
    return { igUserId: process.env.META_ITBOOSTER_IG_USER_ID, token: process.env.META_ITBOOSTER_ACCESS_TOKEN };
  }
  return null;
}

// extractJson foi para ./llm como extrairJson, junto com o chatJson.

// chatJson mora em ./llm desde que a analise de mercado passou a precisar da
// mesma chamada com outro limite de tokens. Mesmo comportamento de antes.

const norm = (h: unknown): string[] =>
  Array.isArray(h)
    ? h.map((x) => String(x).replace(/^#/, "").replace(/\s+/g, "").trim()).filter(Boolean).slice(0, 6)
    : [];

async function callAnalyst(
  cfg: AiConfig,
  a: Persona,
  brand: Brand,
  fonte: Fonte,
  signals: string,
  feedback?: string
): Promise<{ analista: string; idea: RawIdea } | null> {
  const model = a.modelo || cfg.model;
  const alvo =
    fonte === "concorrente"
      ? "inspirada nos CONCORRENTES (tema/ângulo que engajou; NUNCA copie a legenda deles)"
      : fonte === "twitter"
        ? "inspirada nos TWEETS/tendências do X abaixo (assunto em alta; adapte pro público da marca)"
        : "inspirada nas NOTÍCIAS";
  const sys = `Você é ${a.nome}, analista de mídias sociais da ${brand.nome} (${brand.site_url}). Persona: ${
    a.tracos || "equilibrado"
  }. Skills: ${a.skills || "geral"}. ${a.instrucoes} Tom de voz da marca: ${
    brand.tom_voz || "profissional e claro"
  }. Com base nos SINAIS (itens numerados [n]), proponha 1 POST COMPLETO ${alvo}, no SEU estilo. Regras: conecte ao que a marca faz; legenda pronta em pt-BR, 1-3 frases, sem travessão; inclua de 3 a 6 HASHTAGS relevantes (sem #); em "fonte_idx" devolva o número [n] do item usado; em "imagem_prompt" escreva EM PORTUGUÊS um prompt curto e realista pra a imagem (foto editorial, sem texto, sem cara de IA, nada de roxo/neon).${
    feedback ? ` Feedback do gestor pra melhorar: ${feedback}` : ""
  } Em "titulo" devolva o ASSUNTO da pauta em até 8 palavras. Em "justificativa" DEFENDA a escolha em 1 ou 2 frases: por que este assunto, para esta marca, agora, e o que ele faz pelo negócio. É o texto que o gerente lê para aprovar ou devolver, então nada de elogio vago. Responda SOMENTE JSON: {"titulo":"","angulo":"","justificativa":"","legenda":"","formato":"image|carousel|reel","fonte_idx":0,"imagem_prompt":"","hashtags":["",""]}.`;
  const { parsed, usage } = await chatJson(cfg, model, sys, signals);
  await logUsage({ persona: a.nome, tipo: "sugestao", model, brand_id: brand.id, ...usage });
  const idea = parsed as RawIdea | null;
  if (!idea?.legenda) return null;
  return { analista: a.nome, idea };
}

const idxOf = (n: unknown, max: number) => (typeof n === "number" && n >= 0 && n < max ? n : null);

/** Gera sugestões do time. opts.fonte limita a uma fonte; sem fonte, gera ambas. */
export async function generateSuggestions(
  brand: Brand,
  cfg: AiConfig,
  opts: { fonte?: Fonte; feedback?: string } = {}
): Promise<SuggestResult> {
  const { fonte, feedback } = opts;
  const [sources, analystsRaw] = await Promise.all([listSources(brand.id), listAnalysts()]);
  const analysts =
    analystsRaw.length > 0
      ? analystsRaw
      : ([{ id: "", nome: "Analista", papel: "analista", tracos: "", instrucoes: "", modelo: "", skills: "", ativo: true }] as Persona[]);
  const warnings: string[] = [];
  const meta = { rss: 0, competitors: 0, tweets: 0, trends: 0, warnings };

  async function genForFonte(f: Fonte): Promise<Idea[]> {
    let signals = "";
    let refs: { url: string | null; label: string | null }[] = [];

    if (f === "noticia") {
      const rssUrls = sources.filter((s) => s.kind === "rss").slice(0, 3);
      const rssItems: RssItem[] = (await Promise.all(rssUrls.map((s) => fetchRss(s.value)))).flat().slice(0, 12);
      meta.rss = rssItems.length;
      refs = rssItems.map((i) => ({ url: i.link || null, label: i.title || null }));
      signals = rssItems.length
        ? `NOTÍCIAS:\n${rssItems.map((i, idx) => `[${idx}] ${i.title}`).join("\n")}`
        : "NOTÍCIAS: (nenhuma; use conhecimento do setor)";
    } else if (f === "twitter") {
      const terms = sources.filter((s) => s.kind === "twitter").slice(0, 3).map((s) => s.value);
      const queries = terms.length ? terms : [brand.nome];
      const trendsPromise = twitterTrends(10);
      const gtrendsPromise = googleTrends(10, "BR");
      const batches = await Promise.all(queries.map((q) => twitterSignals(q, 10)));
      const [trends, gtrends] = await Promise.all([trendsPromise, gtrendsPromise]);
      const tweets = batches.flat().sort((a, b) => b.likes + b.retweets - (a.likes + a.retweets)).slice(0, 12);
      if (!tweets.length && !trends.length && !gtrends.length)
        warnings.push("Twitter/X sem dados (microserviço não configurado ou sem resultados)");
      meta.tweets = tweets.length;
      meta.trends = trends.length + gtrends.length;
      refs = tweets.map((t) => ({ url: t.url || null, label: `@${t.user}` }));
      const trendsBlock = trends.length
        ? `TRENDING TOPICS agora no X (cite só se fizer sentido pro nicho da marca):\n${trends
            .map((t, idx) => `[T${idx}] ${t.name}${t.count ? ` (${t.count} posts)` : ""}`)
            .join("\n")}\n\n`
        : "";
      const gtrendsBlock = gtrends.length
        ? `TENDÊNCIAS DE BUSCA (Google Trends BR; cite só se fizer sentido pro nicho):\n${gtrends
            .map((t, idx) => `[G${idx}] ${t.name}${t.count ? ` (~${t.count} buscas)` : ""}`)
            .join("\n")}\n\n`
        : "";
      signals =
        trendsBlock +
        gtrendsBlock +
        (tweets.length
          ? `TWEETS/TENDÊNCIAS (o que está em alta; inspiração, não copiar):\n${tweets
              .map((t, idx) => `[${idx}] @${t.user} (${t.likes} likes): ${(t.text || "").replace(/\s+/g, " ").slice(0, 140)}`)
              .join("\n")}`
          : "TWEETS: (sem dados; proponha com base no nicho da marca)");
    } else {
      const comps = sources.filter((s) => s.kind === "competitor").slice(0, 5);
      const acc = tokenParaLeitura(brand);
      let compPosts: CompPost[] = [];
      if (acc && comps.length) {
        const batches = await Promise.all(
          comps.map(async (c) => (await competitorTopPosts(acc, c.value, 2)).map((p) => ({ ...p, username: c.value })))
        );
        compPosts = batches.flat().sort((a, b) => b.likes + b.comments - (a.likes + a.comments)).slice(0, 8);
      } else if (comps.length && !acc) {
        warnings.push("sem conta IG conectada pra ler concorrentes");
      }
      meta.competitors = compPosts.length;
      refs = compPosts.map((p) => ({ url: p.permalink ?? null, label: `@${p.username}` }));
      signals = compPosts.length
        ? `CONCORRENTES (o que engajou; inspiração de tema, não copiar):\n${compPosts
            .map((p, idx) => `[${idx}] @${p.username} (${p.likes} curtidas): ${(p.caption || "").replace(/\s+/g, " ").slice(0, 140)}`)
            .join("\n")}`
        : "CONCORRENTES: (sem dados; proponha com base no posicionamento da marca)";
    }

    const results = (await Promise.all(analysts.map((a) => callAnalyst(cfg, a, brand, f, signals, feedback)))).filter(
      Boolean
    ) as { analista: string; idea: RawIdea }[];

    return results.map(({ analista, idea }) => {
      const i = idxOf(idea.fonte_idx, refs.length);
      return {
        titulo: idea.titulo,
        angulo: idea.angulo,
        justificativa: idea.justificativa,
        legenda: idea.legenda,
        formato: idea.formato,
        analista,
        hashtags: norm(idea.hashtags),
        imagem_prompt: idea.imagem_prompt ?? null,
        ref_url: i !== null ? refs[i].url : null,
        ref_label: i !== null ? refs[i].label : null,
      } as Idea;
    });
  }

  const noticias = !fonte || fonte === "noticia" ? await genForFonte("noticia") : [];
  const concorrentes = !fonte || fonte === "concorrente" ? await genForFonte("concorrente") : [];
  const twitters = fonte === "twitter" ? await genForFonte("twitter") : [];

  return {
    noticias,
    concorrentes,
    twitters,
    analysts: analysts.map((a) => ({ nome: a.nome, modelo: a.modelo || cfg.model })),
    meta,
  };
}

/**
 * Pauta de pilar FIXO: a que nasce da própria marca, sem fonte externa.
 *
 * Por que isto não existia e precisava existir: até aqui o planner só sabia
 * gerar a partir de sinal de fora (RSS, concorrente, X). Os cinco pilares
 * padrão são Serviço, Prova, Bastidor, Notícia e Concorrente, e os dois
 * últimos são os únicos com fonte. Resultado medido em 09/12/2026 nos
 * rascunhos da `itbooster`: "Xiaomi lança", "SUV elétrico da BYD", "BYD lidera
 * vendas". Notícia de tecnologia, nenhuma linha sobre o que a IT Booster faz.
 * A marca pagava LLM para falar de outras empresas.
 *
 * O sinal aqui é o dossiê da marca, pelo mesmo `contextoDaMarca` que a fila de
 * agentes usa. Uma versão só do "quem é esta marca" para todo mundo.
 *
 * Devolve null quando não há matéria-prima: marca sem descrição e sem dossiê
 * não rende pauta de Serviço, e inventar o que a empresa vende é pior que não
 * postar. Quem chama trata o null como vaga não preenchida, e o motivo aparece
 * no retorno do cron.
 */
export async function gerarPelaCasa(
  brand: Brand,
  cfg: AiConfig,
  pilar: { chave: string; nome: string; descricao: string },
): Promise<Idea | null> {
  const contexto = contextoDaMarca(brand);
  // sem oferta nem descrição o contexto vira só nome e tom de voz: duas linhas
  const magro = contexto.split("\n").length <= 2;
  if (magro) return null;

  const [analystsRaw] = await Promise.all([listAnalysts()]);
  const a: Persona =
    analystsRaw[0] ??
    ({ id: "", nome: "Analista", papel: "analista", tracos: "", instrucoes: "", modelo: "", skills: "", ativo: true } as Persona);
  const model = a.modelo || cfg.model;

  const sys =
    `Você é ${a.nome}, analista de mídias sociais da ${brand.nome}. ${a.instrucoes ?? ""} ` +
    `Proponha 1 POST COMPLETO do pilar "${pilar.nome}": ${pilar.descricao}. ` +
    `Use SOMENTE o que o dossiê abaixo afirma sobre a empresa. ` +
    `É proibido inventar número, cliente, prêmio, caso de sucesso ou depoimento: ` +
    `se o dossiê não traz, não existe. Nada de notícia de terceiros nem de outras empresas. ` +
    `Regras: legenda pronta em pt-BR, 1 a 3 frases, sem travessão; de 3 a 6 HASHTAGS (sem #); ` +
    `em "imagem_prompt" escreva EM PORTUGUÊS um prompt curto e realista (foto editorial, sem texto, ` +
    `sem cara de IA, nada de roxo/neon). Em "titulo" o assunto em até 8 palavras. ` +
    `Em "justificativa" defenda a escolha em 1 ou 2 frases, para o gerente aprovar ou devolver. ` +
    `Responda SOMENTE JSON: {"titulo":"","angulo":"","justificativa":"","legenda":"",` +
    `"formato":"image|carousel|reel","imagem_prompt":"","hashtags":["",""]}.`;

  const { parsed, usage } = await chatJson(cfg, model, sys, contexto);
  await logUsage({ persona: a.nome, tipo: "sugestao", model, brand_id: brand.id, ...usage });
  const idea = parsed as RawIdea | null;
  if (!idea?.legenda) return null;

  return {
    titulo: idea.titulo,
    angulo: idea.angulo,
    justificativa: idea.justificativa,
    legenda: idea.legenda,
    formato: idea.formato,
    analista: a.nome,
    hashtags: Array.isArray(idea.hashtags) ? idea.hashtags : [],
    // pauta da casa não tem link de origem: a fonte é a própria marca
    ref_url: null,
    ref_label: `pilar: ${pilar.nome}`,
    imagem_prompt: idea.imagem_prompt ?? null,
  };
}

/**
 * Pauta em que a casa apresenta UM produto do portfólio.
 *
 * Diferente de `gerarPelaCasa` em dois pontos que importam. O contexto é o do
 * PRODUTO, não o da casa, para o post dizer o que aquele produto resolve em
 * vez de repetir a descrição da agência. E quem fala continua sendo a casa:
 * o post sai no perfil da IT Booster recomendando o produto, não no perfil do
 * produto. Confundir os dois geraria um post que parece estar no feed errado.
 *
 * Sem dossiê do produto o retorno é null, pela mesma razão de sempre: sem
 * matéria-prima o modelo inventa, e produto inventado vira promessa falsa.
 */
export async function gerarSobreProduto(
  casa: Brand,
  cfg: AiConfig,
  pilar: { chave: string; nome: string; descricao: string },
  produto: { slug: string; nome: string; descricao: string },
): Promise<Idea | null> {
  // a descrição do produto já vem do contextoDaMarca dele; duas linhas
  // significam só nome e tom de voz, ou seja, dossiê vazio
  if (produto.descricao.split("\n").length <= 2) return null;

  const [analystsRaw] = await Promise.all([listAnalysts()]);
  const a: Persona =
    analystsRaw[0] ??
    ({ id: "", nome: "Analista", papel: "analista", tracos: "", instrucoes: "", modelo: "", skills: "", ativo: true } as Persona);
  const model = a.modelo || cfg.model;

  const sys =
    `Você é ${a.nome}, analista de mídias sociais da ${casa.nome}. ${a.instrucoes ?? ""} ` +
    `Proponha 1 POST COMPLETO em que a ${casa.nome} APRESENTA o seu produto "${produto.nome}". ` +
    `Quem publica é a ${casa.nome}, falando de um produto da casa para o público dela: ` +
    `escreva na voz de quem construiu o produto, nunca como se o perfil fosse o do próprio produto. ` +
    `Use SOMENTE o que o dossiê abaixo afirma sobre o produto. ` +
    `É proibido inventar número, cliente, preço, prazo, prêmio ou depoimento: ` +
    `se o dossiê não traz, não existe. Nada de notícia de terceiros. ` +
    `Regras: legenda pronta em pt-BR, 1 a 3 frases, sem travessão; de 3 a 6 HASHTAGS (sem #); ` +
    `em "imagem_prompt" escreva EM PORTUGUÊS um prompt curto e realista (foto editorial, sem texto, ` +
    `sem cara de IA, nada de roxo/neon). Em "titulo" o assunto em até 8 palavras. ` +
    `Em "justificativa" defenda a escolha em 1 ou 2 frases, para o gerente aprovar ou devolver. ` +
    `Responda SOMENTE JSON: {"titulo":"","angulo":"","justificativa":"","legenda":"",` +
    `"formato":"image|carousel|reel","imagem_prompt":"","hashtags":["",""]}.`;

  const { parsed, usage } = await chatJson(cfg, model, sys, produto.descricao);
  await logUsage({ persona: a.nome, tipo: "sugestao", model, brand_id: casa.id, ...usage });
  const idea = parsed as RawIdea | null;
  if (!idea?.legenda) return null;

  return {
    titulo: idea.titulo,
    angulo: idea.angulo,
    justificativa: idea.justificativa,
    legenda: idea.legenda,
    formato: idea.formato,
    analista: a.nome,
    hashtags: Array.isArray(idea.hashtags) ? idea.hashtags : [],
    ref_url: null,
    ref_label: `pilar: ${pilar.nome} (${produto.nome})`,
    imagem_prompt: idea.imagem_prompt ?? null,
  };
}

export async function generateSuggestionsById(
  brandId: string,
  cfg: AiConfig,
  opts: { fonte?: Fonte; feedback?: string } = {}
): Promise<SuggestResult | null> {
  const brand = await getBrandById(brandId);
  if (!brand) return null;
  return generateSuggestions(brand, cfg, opts);
}
