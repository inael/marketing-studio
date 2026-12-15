import { sql } from "./db";
import { ETAPAS, ROTULO_ETAPA, type Etapa } from "./etapas";
import { acoesDaEtapa, esperaHumano, moverEtapa } from "./workflow";
import { getAiConfig, getCiclo, getSettings } from "./settings";
import { chatJson } from "./llm";
import { logUsage } from "./usage";
import { prazoDoCard } from "./ciclo";
import { getManager, type Persona } from "./personas";
import { getBrandById } from "./brands";
import { contextoDaMarca } from "./dossie";
import { avatarPixel } from "./avatar-pixel";
import { algumaDecisaoEm, modoDaEtapa, modoDoGestor, type ModoGestor } from "./gestor-modo";

export type AcaoParecer = "aprovar" | "avancar" | "devolver" | "esperar";

export type Parecer = {
  id: string;
  post_id: string;
  etapa: Etapa;
  acao: AcaoParecer;
  parecer: string;
  risco: string | null;
  confianca: number | null;
  autor: string;
  modelo: string | null;
  decidido: "aceito" | "recusado" | null;
  decidido_por: string | null;
  decidido_em: string | null;
  motivo: string | null;
  created_at: string;
};

/**
 * Quem é o gestor, com nome e cara.
 *
 * O quadro falava de "gestor por IA" como se fosse um serviço, e a cara dele
 * era um bonequinho de jogo gerado da palavra "gestor-ia". Mas o time existe
 * no banco: há uma persona com papel de gestor, nome, traços e modelo. Usar
 * essa pessoa em vez de um robô genérico muda o que a tela diz — "Marina
 * recomenda devolver" é uma frase que alguém julga; "o sistema recomenda" é
 * uma frase que alguém obedece ou ignora.
 *
 * Sem nenhuma persona gestora cadastrada, devolve null: a tela diz que falta
 * cadastrar o gestor, em vez de inventar um nome.
 */
export type GestorDaCasa = {
  id: string | null;
  nome: string;
  titulo: string;
  foto: string;
  /** true quando a foto é o bonequinho gerado, e não um retrato de verdade */
  fotoGerada: boolean;
  modelo: string | null;
  persona: Persona | null;
};

export async function gestorDaCasa(): Promise<GestorDaCasa | null> {
  const p = await getManager();
  if (!p) return null;
  return {
    id: p.id,
    nome: p.nome,
    titulo: p.titulo?.trim() || "Gestor de conteúdo",
    foto: p.foto_url ?? avatarPixel(p.nome),
    fotoGerada: !p.foto_url,
    modelo: p.modelo?.trim() || null,
    persona: p,
  };
}

/** o modo em vigor, já lido do banco */
export async function modoAtualDoGestor(): Promise<ModoGestor> {
  return modoDoGestor(await getSettings());
}

type LinhaParecer = Omit<Parecer, "id"> & { id: string | number };

const normalizar = (r: LinhaParecer): Parecer => ({ ...r, id: String(r.id) });

/** o parecer em aberto de cada card, para o quadro desenhar de uma vez */
export async function pareceresDosCards(ids: string[]): Promise<Map<string, Parecer>> {
  const mapa = new Map<string, Parecer>();
  if (ids.length === 0) return mapa;
  const linhas = await sql<LinhaParecer[]>`
    select * from post_parecer
    where post_id = any(${ids}::uuid[]) and decidido is null
    order by created_at desc`;
  // o mais recente de cada card ganha: a chave única do banco já impede dois
  // em aberto na mesma etapa, mas o card pode ter andado de etapa e deixado um
  // parecer velho para trás
  for (const l of linhas) if (!mapa.has(l.post_id)) mapa.set(l.post_id, normalizar(l));
  return mapa;
}

export async function parecerPorId(id: string): Promise<Parecer | null> {
  const [l] = await sql<LinhaParecer[]>`select * from post_parecer where id = ${id}`;
  return l ? normalizar(l) : null;
}

type LinhaDoCard = {
  id: string;
  brand_id: string;
  etapa: string;
  etapa_desde: string | null;
  assunto: string | null;
  justificativa: string | null;
  legenda: string | null;
  imagem_prompt: string | null;
  media: string[] | null;
  pilar: string | null;
  fonte_label: string | null;
  etapa_motivo: string | null;
};

/**
 * O parecer de um card, escrito pelo gestor.
 *
 * Por que a recomendação vem em JSON com ação separada do texto: para o botão
 * "Aceitar" poder executar exatamente o que foi recomendado. Um parecer em
 * prosa livre obrigaria quem lê a traduzir a opinião em clique, e aí a metade
 * do caminho continuaria manual.
 *
 * A lista de ações oferecidas é a MESMA que o card oferece àquela etapa. Deixar
 * o modelo recomendar "devolver" numa etapa que não tem devolução produziria um
 * parecer impossível de aceitar — pior que não ter parecer.
 */
export async function escreverParecer(
  postId: string
): Promise<{ ok: true; parecer: Parecer } | { ok: false; error: string }> {
  const [p] = await sql<LinhaDoCard[]>`
    select id, brand_id, etapa, etapa_desde, assunto, justificativa, legenda, imagem_prompt,
           media, pilar, fonte_label, etapa_motivo
    from posts where id = ${postId} and deleted_at is null`;
  if (!p) return { ok: false, error: "o card não existe mais" };

  const etapa = (p.etapa ?? "entrada") as Etapa;
  if (!(ETAPAS as readonly string[]).includes(etapa)) {
    return { ok: false, error: `etapa desconhecida: ${p.etapa}` };
  }

  const gestor = await gestorDaCasa();
  if (!gestor) return { ok: false, error: "nenhuma persona com papel de gestor está ativa no time" };

  const settings = await getSettings();
  const cfg = await getAiConfig(settings);
  if (!cfg) return { ok: false, error: "IA de texto não configurada: preencha o provedor em Config" };

  const brand = await getBrandById(p.brand_id);
  if (!brand) return { ok: false, error: "marca do card não encontrada" };

  const permitidas = acoesDaEtapa(etapa);
  const podeDevolver = permitidas.includes("devolver");
  const acaoDeSeguir: AcaoParecer = esperaHumano(etapa) ? "aprovar" : "avancar";
  const opcoes = [acaoDeSeguir, ...(podeDevolver ? (["devolver"] as const) : []), "esperar"] as const;

  const voz = [gestor.persona?.tracos?.trim(), gestor.persona?.instrucoes?.trim()]
    .filter(Boolean)
    .join(" ");

  const sys =
    `Você é ${gestor.nome}, ${gestor.titulo} desta marca, revisando a fila de produção.\n` +
    (voz ? `Como você trabalha: ${voz}\n` : "") +
    `\n${contextoDaMarca(brand)}\n\n` +
    `Sua tarefa: dar um parecer curto sobre UM card parado na etapa "${ROTULO_ETAPA[etapa]}" e ` +
    `recomendar o que fazer com ele. Quem decide é uma pessoa, que vai ler o seu parecer antes ` +
    `de clicar — escreva para ela, não para um log.\n\n` +
    `Ações que você pode recomendar: ${opcoes.join(", ")}.\n` +
    `- "${acaoDeSeguir}": o card está bom para seguir adiante.\n` +
    (podeDevolver
      ? `- "devolver": precisa refazer. Só recomende isto com uma orientação CONCRETA do que mudar; ` +
        `"não atende aos critérios" não serve, porque não diz a ninguém o que corrigir.\n`
      : "") +
    `- "esperar": falta informação para julgar, ou o problema é de outra etapa.\n\n` +
    `Regras de escrita: português do Brasil, no máximo 3 frases no parecer, sem travessão, ` +
    `sem elogio vazio. Aponte o que viu no material, não o procedimento.\n` +
    `Responda SOMENTE em JSON: ` +
    `{"acao":"...","parecer":"...","risco":"...","confianca":0}\n` +
    `"risco" é o que pode dar errado se a sua recomendação for seguida (string vazia se não vê ` +
    `nenhum). "confianca" é um inteiro de 0 a 100.`;

  const user = [
    `Assunto da pauta: ${p.assunto?.trim() || "(nenhum escrito)"}`,
    `Por que esta pauta: ${p.justificativa?.trim() || "(sem defesa escrita)"}`,
    p.pilar ? `Pilar de conteúdo: ${p.pilar}` : null,
    p.fonte_label ? `Origem do sinal: ${p.fonte_label}` : null,
    `Legenda escrita até agora: ${p.legenda?.trim() || "(vazia)"}`,
    `Arte: ${(p.media ?? []).length > 0 ? "já existe uma imagem no card" : "nenhuma imagem ainda"}`,
    p.imagem_prompt ? `Como a arte foi pedida: ${p.imagem_prompt}` : null,
    p.etapa_motivo ? `Este card já foi devolvido antes, com o motivo: ${p.etapa_motivo}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const modelo = gestor.modelo ?? cfg.model;
  const r = await chatJson(cfg, modelo, sys, user, { temperature: 0.4, maxTokens: 500 });
  if (r.erro) return { ok: false, error: r.erro };

  const bruto = r.parsed as { acao?: unknown; parecer?: unknown; risco?: unknown; confianca?: unknown } | null;
  const texto = String(bruto?.parecer ?? "").trim();
  if (texto.length < 20) return { ok: false, error: "o modelo devolveu um parecer vazio demais para mostrar" };

  let acao = String(bruto?.acao ?? "").trim() as AcaoParecer;
  if (!(opcoes as readonly string[]).includes(acao)) acao = "esperar";
  // devolver sem orientação é o parecer que não ajuda ninguém: vira espera, e o
  // texto do modelo continua à vista para quem for julgar
  if (acao === "devolver" && texto.length < 40) acao = "esperar";

  const risco = String(bruto?.risco ?? "").trim() || null;
  const conf = Number(bruto?.confianca);
  const confianca = Number.isFinite(conf) ? Math.max(0, Math.min(100, Math.round(conf))) : null;

  // Um parecer por card e etapa. O índice único do banco é quem garante isso
  // mesmo com duas varreduras concorrentes; aqui a cláusula só evita o erro.
  const [salvo] = await sql<LinhaParecer[]>`
    insert into post_parecer (post_id, etapa, acao, parecer, risco, confianca, autor, modelo)
    values (${postId}, ${etapa}, ${acao}, ${texto}, ${risco}, ${confianca}, ${gestor.nome}, ${modelo})
    on conflict (post_id, etapa) where decidido is null do nothing
    returning *`;

  try {
    await logUsage({
      // o parecer entra como "gestao" no consumo: é o mesmo tipo de trabalho
      // que o gestor já fazia, e um tipo novo quebraria os relatórios de custo
      tipo: "gestao",
      brand_id: p.brand_id,
      model: modelo,
      persona: gestor.nome,
      prompt_tokens: r.usage.prompt_tokens,
      completion_tokens: r.usage.completion_tokens,
      total_tokens: r.usage.total_tokens,
    });
  } catch {
    // a contabilidade não pode apagar um parecer que já está escrito
  }

  if (!salvo) {
    // outra varredura chegou primeiro: o parecer dela vale, e é o que a tela mostra
    const [atual] = await sql<LinhaParecer[]>`
      select * from post_parecer where post_id = ${postId} and etapa = ${etapa} and decidido is null
      order by created_at desc limit 1`;
    return atual
      ? { ok: true, parecer: normalizar(atual) }
      : { ok: false, error: "o parecer não foi gravado" };
  }
  return { ok: true, parecer: normalizar(salvo) };
}

export type Opinado = { post: string; etapa: Etapa; acao: AcaoParecer | "erro"; detalhe?: string };

/**
 * A ronda do consultor: olha os cards cujo tempo acabou e escreve o parecer.
 *
 * Mesmo gatilho do modo automático — o prazo do card estourado — e de
 * propósito: é o instante em que alguém precisava ter decidido e não decidiu.
 * O que muda é o que acontece ali. No automático o card anda; no consultor
 * fica parado com uma opinião em cima dele.
 *
 * Teto por rodada: cada parecer é uma chamada de LLM paga. Uma fila de
 * cinquenta cards atrasados não pode virar cinquenta cobranças numa varredura
 * de cron que ninguém está olhando. Os mais antigos vêm primeiro, que são os
 * que mais seguram o dia.
 */
export async function opinarSobreCardsVencidos(
  agora = new Date(),
  teto = 8
): Promise<{ ok: boolean; skipped?: string; opinados: Opinado[] }> {
  const settings = await getSettings();
  // de novo por decisão: pode haver etapa no consultor com o resto desligado
  if (!algumaDecisaoEm(settings, "consultor")) {
    return { ok: true, skipped: "nenhuma decisão no consultor", opinados: [] };
  }
  const ciclo = await getCiclo(settings);
  if (!ciclo.ativo) return { ok: true, skipped: "ciclo desligado", opinados: [] };

  const abertos = await sql<{ id: string; etapa: string; etapa_desde: string | null }[]>`
    select p.id, p.etapa, p.etapa_desde from posts p
    where p.status = 'draft' and p.deleted_at is null and p.etapa_desde is not null
      and p.etapa is not null and p.etapa <> 'pronta'
      and not exists (
        select 1 from post_parecer x
        where x.post_id = p.id and x.etapa = p.etapa and x.decidido is null
      )
    order by p.etapa_desde
    limit 200`;

  const opinados: Opinado[] = [];
  for (const linha of abertos) {
    if (opinados.length >= teto) break;
    const etapa = linha.etapa as Etapa;
    if (!(ETAPAS as readonly string[]).includes(etapa)) continue;
    // parecer só nas etapas que pedem conselho: nas automáticas quem age é o
    // avaliador, e nas desligadas o silêncio é a configuração
    if (modoDaEtapa(settings, etapa) !== "consultor") continue;
    const prazo = prazoDoCard(etapa, linha.etapa_desde, ciclo, agora);
    if (!prazo || prazo.estado !== "estourado") continue;

    const r = await escreverParecer(linha.id);
    opinados.push(
      r.ok
        ? { post: linha.id, etapa, acao: r.parecer.acao }
        : { post: linha.id, etapa, acao: "erro", detalhe: r.error }
    );
  }

  return { ok: true, opinados };
}

/**
 * Aceitar o parecer é executar a recomendação, pelo mesmo caminho das pessoas.
 *
 * Nenhum atalho: chama `moverEtapa` com as mesmas travas (arte obrigatória
 * antes de ficar pronta, etapa que não aceita a ação, card que já andou). Um
 * caminho paralelo aqui divergiria do outro na primeira regra nova, e o parecer
 * aceito faria algo que o botão da pessoa não faz.
 *
 * O parecer é marcado como decidido ANTES de voltar: aceito que falha na trava
 * continua decidido, com o erro à vista, em vez de voltar à fila e ser
 * reescrito pela próxima varredura.
 */
export async function aceitarParecer(
  id: string,
  quem: string
): Promise<{ ok: boolean; error?: string }> {
  const parecer = await parecerPorId(id);
  if (!parecer) return { ok: false, error: "este parecer não existe mais" };
  if (parecer.decidido) return { ok: false, error: `este parecer já foi ${parecer.decidido}` };

  if (parecer.acao === "esperar") {
    return { ok: false, error: "este parecer não recomenda nenhuma ação: ele pede mais informação" };
  }

  // o card andou depois do parecer: o que foi analisado não é mais o que está lá
  const [atual] = await sql<{ etapa: string | null }[]>`select etapa from posts where id = ${parecer.post_id}`;
  if (!atual) return { ok: false, error: "o card não existe mais" };
  if ((atual.etapa ?? "entrada") !== parecer.etapa) {
    await sql`update post_parecer set decidido = 'recusado', decidido_por = ${quem},
      decidido_em = now(), motivo = 'o card mudou de etapa antes da decisão' where id = ${id}`;
    return { ok: false, error: "o card saiu dessa etapa depois do parecer: peça uma análise nova" };
  }

  await sql`update post_parecer set decidido = 'aceito', decidido_por = ${quem}, decidido_em = now()
    where id = ${id}`;

  const r = await moverEtapa(
    parecer.post_id,
    parecer.acao === "aprovar" ? "aprovar" : parecer.acao === "devolver" ? "devolver" : "avancar",
    parecer.acao === "devolver" ? `${parecer.autor}: ${parecer.parecer}` : null
  );
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** recusar guarda o porquê: é o que permite saber depois onde o gestor errava */
export async function recusarParecer(
  id: string,
  quem: string,
  motivo: string | null
): Promise<{ ok: boolean; error?: string }> {
  const parecer = await parecerPorId(id);
  if (!parecer) return { ok: false, error: "este parecer não existe mais" };
  if (parecer.decidido) return { ok: false, error: `este parecer já foi ${parecer.decidido}` };
  await sql`update post_parecer set decidido = 'recusado', decidido_por = ${quem}, decidido_em = now(),
    motivo = ${motivo?.trim() || null} where id = ${id}`;
  return { ok: true };
}
