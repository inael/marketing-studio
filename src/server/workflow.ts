import { sql } from "./db";
import { ETAPAS as _ETAPAS, TRILHAS as _TRILHAS, type Etapa, type Trilha } from "./etapas";
import { getPost } from "./posts";
import { auditar, usuarioAtual } from "./permissoes";
import { transicionar } from "./post-estado";
import { enfileirar } from "./fila";
import { formatoDoTipo, type Formato } from "./formatos";

// Workflow da operação com agentes e supervisão humana (docs/fluxo-workflow.md).
// A etapa vale só enquanto o post é rascunho (status draft). O status de publicação segue o de sempre.
export {
  ETAPAS,
  TRILHAS,
  ROTULO_TRILHA,
  ROTULO_ETAPA,
  type Etapa,
  type Trilha,
} from "./etapas";

// Quem faz cada etapa, pelo nome do agente do desenho (número entre parênteses).
export function quemFaz(etapa: Etapa, trilha: Trilha): string {
  switch (etapa) {
    case "entrada":
      return "Orquestrador (1) e Tendências (2)";
    case "adaptacao":
      return "Tendências (2)";
    case "redacao":
      return trilha === "pago" ? "Redator de anúncios (7)" : "Estrategista editorial (4)";
    case "roteiro":
      return "Roteirista";
    case "storyboard":
      return "Diretor de cena";
    case "revisao_copy":
    case "revisao_arte":
      return "Revisor de marca (3)";
    case "aprovacao_copy":
      return trilha === "pago" ? "Supervisor de mídia paga" : "Supervisor de conteúdo";
    case "design":
      return trilha === "pago" ? "Diretor de arte (8)" : "Designer (5)";
    case "aprovacao_arte":
      return "Supervisor criativo";
    case "pronta":
      return "Orquestrador (1), para agendar";
  }
}

export type AcaoEtapa = "avancar" | "aprovar" | "devolver";
export type ResultadoEtapa = { ok: true; para: Etapa } | { ok: false; error: string };

const EQUIPE = ["gestor", "analista"];

type Regra = { para: Etapa; papeis: string[]; exigeMotivo: boolean };

/**
 * Regra única: o que cada ação faz em cada etapa, e quais papéis podem fazer.
 *
 * O formato entra aqui porque os dois caminhos divergem no meio: da Adaptação,
 * um card de feed segue para a Redação e um de stories segue para o Roteiro. A
 * alternativa seria duplicar a tabela inteira, e duas tabelas de transição
 * divergem na primeira regra nova que alguém esquecer de copiar.
 */
function regra(etapa: Etapa, acao: AcaoEtapa, trilha: Trilha, formato: Formato = "feed"): Regra | null {
  const supervisorCopy = trilha === "pago" ? "supervisor_midia" : "supervisor_conteudo";
  const stories = formato === "stories";
  // para onde a aprovação do meio devolve, e de onde o Design recebe: num reel
  // o trabalho a refazer é o roteiro, não a legenda
  const antesDaAprovacao: Etapa = stories ? "storyboard" : "redacao";
  switch (etapa) {
    case "entrada":
      return acao === "avancar" ? { para: "adaptacao", papeis: EQUIPE, exigeMotivo: false } : null;
    case "adaptacao":
      if (acao === "avancar") {
        return { para: stories ? "roteiro" : "redacao", papeis: EQUIPE, exigeMotivo: false };
      }
      // reprovar existe em toda etapa que tem uma anterior: quem recebe o card
      // mal adaptado precisa poder mandar de volta com a orientação, em vez de
      // tocar adiante um trabalho que já nasceu torto
      if (acao === "devolver") return { para: "entrada", papeis: EQUIPE, exigeMotivo: true };
      return null;
    case "redacao":
      if (acao === "avancar") return { para: "revisao_copy", papeis: EQUIPE, exigeMotivo: false };
      if (acao === "devolver") return { para: "adaptacao", papeis: EQUIPE, exigeMotivo: true };
      return null;
    case "revisao_copy":
      if (acao === "avancar") return { para: "aprovacao_copy", papeis: EQUIPE, exigeMotivo: false };
      if (acao === "devolver") return { para: "redacao", papeis: EQUIPE, exigeMotivo: true };
      return null;
    // O roteiro quebra a ideia em cenas; o storyboard desenha cada uma. Separar
    // as duas é o que permite reprovar o storyboard sem jogar fora o roteiro:
    // às vezes o texto está certo e só o enquadramento está errado.
    case "roteiro":
      if (acao === "avancar") return { para: "storyboard", papeis: EQUIPE, exigeMotivo: false };
      if (acao === "devolver") return { para: "adaptacao", papeis: EQUIPE, exigeMotivo: true };
      return null;
    case "storyboard":
      if (acao === "avancar") return { para: "aprovacao_copy", papeis: EQUIPE, exigeMotivo: false };
      if (acao === "devolver") return { para: "roteiro", papeis: EQUIPE, exigeMotivo: true };
      return null;
    case "aprovacao_copy":
      if (acao === "aprovar") return { para: "design", papeis: ["gestor", supervisorCopy], exigeMotivo: false };
      if (acao === "devolver") {
        return { para: antesDaAprovacao, papeis: ["gestor", supervisorCopy], exigeMotivo: true };
      }
      return null;
    case "design":
      if (acao === "avancar") return { para: "revisao_arte", papeis: EQUIPE, exigeMotivo: false };
      if (acao === "devolver") return { para: antesDaAprovacao, papeis: EQUIPE, exigeMotivo: true };
      return null;
    case "revisao_arte":
      if (acao === "avancar") return { para: "aprovacao_arte", papeis: EQUIPE, exigeMotivo: false };
      if (acao === "devolver") return { para: "design", papeis: EQUIPE, exigeMotivo: true };
      return null;
    case "aprovacao_arte":
      if (acao === "aprovar") return { para: "pronta", papeis: ["gestor", "supervisor_criativo"], exigeMotivo: false };
      if (acao === "devolver") return { para: "design", papeis: ["gestor", "supervisor_criativo"], exigeMotivo: true };
      return null;
    case "pronta":
      return null;
  }
}

/** ações que aparecem como botão numa etapa (igual nas duas trilhas) */
export function acoesDaEtapa(etapa: Etapa, formato: Formato = "feed"): AcaoEtapa[] {
  const acoes: AcaoEtapa[] = ["avancar", "aprovar", "devolver"];
  return acoes.filter((a) => regra(etapa, a, "organico", formato) !== null);
}

/** para onde cada ação leva, já na língua do formato: o rótulo do botão */
export function destinoDaEtapa(
  etapa: Etapa,
  acao: AcaoEtapa,
  formato: Formato = "feed"
): Etapa | null {
  return regra(etapa, acao, "organico", formato)?.para ?? null;
}

function ehEtapa(v: unknown): v is Etapa {
  return typeof v === "string" && (_ETAPAS as readonly string[]).includes(v);
}
function ehTrilha(v: unknown): v is Trilha {
  return typeof v === "string" && (_TRILHAS as readonly string[]).includes(v);
}

async function papelNaMarca(brandId: string): Promise<string | null> {
  const usuario = await usuarioAtual();
  if (!usuario) return null;
  const [v] = await sql<{ role: string }[]>`select role from brand_members where user_id = ${usuario} and brand_id = ${brandId}`;
  return v?.role ?? null;
}

export async function moverEtapa(
  postId: string,
  acao: AcaoEtapa,
  motivo?: string | null,
  /** true quando quem move é o piloto automático, não uma pessoa */
  automatico = false
): Promise<ResultadoEtapa> {
  const p = await getPost(postId);
  if (!p || p.deleted_at) return { ok: false, error: "post não encontrado" };
  if (p.status !== "draft") return { ok: false, error: "esse post já saiu do rascunho; use a tela de Posts" };

  const [linha] = await sql<{ etapa: string; trilha: string; etapa_desde: string | null }[]>`
    select etapa, trilha, etapa_desde from posts where id = ${postId}`;
  const de = linha?.etapa;
  const trilha = linha?.trilha;
  if (!ehEtapa(de) || !ehTrilha(trilha)) return { ok: false, error: "etapa ou trilha inválida" };

  // o tipo do post diz o formato, e o formato diz o caminho: da Adaptação, um
  // carrossel vai para a Redação e um reel vai para o Roteiro
  const formato = formatoDoTipo(p.tipo);
  const r = regra(de, acao, trilha, formato);
  if (!r) return { ok: false, error: "essa ação não existe nesta etapa" };

  const textoMotivo = (motivo ?? "").trim();
  if (r.exigeMotivo && !textoMotivo) return { ok: false, error: "escreva o motivo da devolução" };

  // O piloto automático roda no cron, sem sessão: não há usuário em
  // brand_members para consultar. Ele age como gestor, que é o papel que a
  // operação lhe atribui. A trava que importa (arte antes de ficar pronta)
  // continua valendo logo abaixo, para ele igual.
  let papel = "gestor automático";
  if (!automatico) {
    papel = (await papelNaMarca(p.brand_id)) ?? "";
    if (!papel) return { ok: false, error: "você não tem acesso a esta marca" };
    if (!r.papeis.includes(papel)) {
      return { ok: false, error: `seu papel (${papel}) não pode fazer isso nesta etapa` };
    }
  }

  // a arte precisa existir antes de o post ficar pronto (mesma regra da aprovação em Posts)
  if (r.para === "pronta" && p.media.length === 0) {
    return { ok: false, error: "esse post ainda não tem imagem, gere a arte antes de aprovar" };
  }

  // grava só se a etapa ainda for a lida (corrida entre dois cliques)
  const grav = await sql<{ id: string }[]>`
    update posts set etapa = ${r.para}, etapa_motivo = ${r.exigeMotivo ? textoMotivo : null},
      etapa_desde = now(), updated_at = now()
    where id = ${postId} and etapa = ${de} and status = 'draft'
    returning id`;
  if (grav.length === 0) return { ok: false, error: "a etapa mudou antes; atualize a tela" };

  // Selo de aprovação: quem bateu o martelo e quando. Só nas etapas em que
  // alguém de fato decide (as duas de aprovação), e só quando a ação foi
  // aprovar: devolver não é aprovação, e avançar nas etapas de produção é
  // trabalho, não decisão. Devolvido, o selo anterior cai, senão o card ficaria
  // dizendo "aprovado" enquanto volta para a caixa de entrada do analista.
  if (esperaHumano(de) && acao === "aprovar") {
    const quem = automatico ? "Gestor por IA" : ((await usuarioAtual()) ?? "alguém sem nome");
    await sql`update posts set aprovado_por = ${quem}, aprovado_em = now(),
      aprovacao_tipo = ${automatico ? "gestor" : "manual"} where id = ${postId}`;
  } else if (acao === "devolver") {
    await sql`update posts set aprovado_por = null, aprovado_em = null, aprovacao_tipo = null
      where id = ${postId}`;
  }

  // pronta = aprovado para agendar: o status de publicação passa a approved pelo ponto único de transição
  if (r.para === "pronta") {
    const t = await transicionar(postId, "approved", null, "aprovado no workflow");
    if (!t.ok) {
      await sql`update posts set etapa = ${de}, etapa_motivo = null,
        etapa_desde = ${linha?.etapa_desde ?? null} where id = ${postId}`;
      return { ok: false, error: t.motivo };
    }
  }

  // O que esta etapa entregou, congelado aqui. `p` foi lido antes do update,
  // então é o estado do post no instante em que ele saiu de `de`: comparando
  // com o passo anterior, a tela mostra o que a etapa acrescentou em vez de
  // só dizer que o card andou de coluna.
  try {
    await sql`insert into post_etapa_log (post_id, de, para, quem, motivo, assunto, legenda, imagem, imagem_prompt)
      values (${postId}, ${de}, ${r.para}, ${papel}, ${textoMotivo || null},
        ${p.assunto ?? null}, ${p.legenda ?? null}, ${p.media?.[0] ?? null}, ${p.imagem_prompt ?? null})`;
  } catch {
    // Banco sem a 0024 ainda aceita o registro curto. Perder a passagem
    // inteira por causa do snapshot seria trocar um histórico pobre por
    // nenhum histórico.
    try {
      await sql`insert into post_etapa_log (post_id, de, para, quem, motivo) values (${postId}, ${de}, ${r.para}, ${papel}, ${textoMotivo || null})`;
    } catch {
      // o registro não pode impedir a mudança já gravada
    }
  }

  // A etapa deixou de ser só um rótulo: entrar numa etapa com agente cria o
  // trabalho de verdade. Sem isto o card chegava na Redação e ficava parado
  // sem que ninguém, nem a tela, soubesse dizer se havia alguém trabalhando.
  await enfileirar(postId, r.para);

  await auditar(`workflow.${acao}`, `${de} -> ${r.para}`, p.brand_id);
  return { ok: true, para: r.para };
}

/** coluna do quadro para um post: etapa (rascunho) ou status de publicação */
export type ColunaWorkflow =
  | "entrada"
  | "adaptacao"
  | "redacao"
  | "roteiro"
  | "storyboard"
  | "revisao"
  | "aprovacao"
  | "design"
  | "pronta"
  | "agendado"
  | "publicado"
  | "falhou";

export function colunaDe(status: string, etapa: string | null | undefined): ColunaWorkflow {
  if (status === "published") return "publicado";
  if (status === "failed") return "falhou";
  if (status === "scheduled") return "agendado";
  if (status === "approved") return "pronta";
  switch (etapa) {
    case "adaptacao":
      return "adaptacao";
    case "redacao":
      return "redacao";
    case "roteiro":
      return "roteiro";
    case "storyboard":
      return "storyboard";
    case "revisao_copy":
    case "revisao_arte":
      return "revisao";
    case "aprovacao_copy":
    case "aprovacao_arte":
      return "aprovacao";
    case "design":
      return "design";
    case "pronta":
      return "pronta";
    default:
      return "entrada";
  }
}

// ---------------------------------------------------------------------------
// Departamentos: as colunas do quadro agrupadas como a operação é organizada.
// O desenho da operação tem Marketing (pauta, criação) e a supervisão do
// gerente no meio do caminho. Publicação é o que já saiu do fluxo de produção.
// ---------------------------------------------------------------------------
export type Departamento = "pauta" | "criacao" | "supervisao" | "publicacao";

export const DEPARTAMENTOS: { key: Departamento; label: string; descricao: string }[] = [
  {
    key: "pauta",
    label: "Pauta",
    descricao:
      "Passos 1 e 2. Decide SOBRE O QUE publicar: o assunto chega em Entrada e, na Adaptação, ganha o ângulo da marca. Daqui o card sai para a Redação, que fica em Criação.",
  },
  {
    key: "criacao",
    label: "Criação",
    descricao: "Passos 3 e 6. Produz a peça: a legenda na Redação e a imagem no Design.",
  },
  {
    key: "supervisao",
    label: "Supervisão",
    descricao:
      "Passos 4, 5, 7 e 8. Confere e decide, duas vezes: primeiro a copy, depois a arte. Aprovar segue adiante; devolver manda de volta a quem fez, com o motivo.",
  },
  {
    key: "publicacao",
    label: "Publicação",
    descricao: "Passo 9 em diante. Pronta, agendada, no ar, ou falhou.",
  },
];

export const DEPARTAMENTO_DA_COLUNA: Record<ColunaWorkflow, Departamento> = {
  entrada: "pauta",
  adaptacao: "pauta",
  redacao: "criacao",
  // roteiro e storyboard são trabalho de criação: quem quebra a ideia em cenas
  // e desenha cada uma é a mesma turma que escreve e desenha o estático
  roteiro: "criacao",
  storyboard: "criacao",
  design: "criacao",
  revisao: "supervisao",
  aprovacao: "supervisao",
  pronta: "publicacao",
  agendado: "publicacao",
  publicado: "publicacao",
  falhou: "publicacao",
};

/**
 * A cor de cada departamento, usada no quadro inteiro.
 *
 * Na aba de um departamento só, saber a que time a raia pertence é trivial:
 * todas são do mesmo. Na visão "Todos" as nove raias ficavam lado a lado sem
 * nenhuma marca de grupo, e Entrada parecia tão vizinha de Adaptação quanto de
 * Redação — que é de outro time. A cor é o que recompõe o agrupamento sem
 * precisar ler rótulo nenhum.
 *
 * Nenhuma delas é verde, âmbar ou vermelha de propósito: essas três já querem
 * dizer prazo no painel, e uma raia "amarela" seria lida como atrasada.
 */
export const COR_DEPARTAMENTO: Record<Departamento, string> = {
  pauta: "#a78bfa",
  criacao: "#38bdf8",
  supervisao: "#f472b6",
  publicacao: "#2dd4bf",
};

/** só as etapas em que alguém de carne e osso precisa decidir */
export function esperaHumano(etapa: Etapa): boolean {
  return etapa === "aprovacao_copy" || etapa === "aprovacao_arte";
}

export type PassoHistorico = {
  de: string;
  para: string;
  quem: string | null;
  motivo: string | null;
  quando: string;
  /**
   * O estado do post quando saiu desta etapa: o resultado do trabalho feito
   * ali. Tudo nulo quer dizer passagem registrada antes da 0024, e a tela
   * diz isso em vez de fingir que a etapa não produziu nada.
   */
  assunto?: string | null;
  legenda?: string | null;
  imagem?: string | null;
  imagem_prompt?: string | null;
};

/**
 * Por onde o card já passou: quem moveu, para onde e por quê.
 *
 * É daqui que sai a prova de que uma etapa anterior foi concluída. O card só
 * saiu de Adaptação porque alguém o mandou sair, e esse alguém está gravado.
 * Qualquer outro "concluído" seria chute.
 */
export async function historicoDoCard(postId: string): Promise<PassoHistorico[]> {
  try {
    return await sql<PassoHistorico[]>`
      select de, para, quem, motivo, created_at as quando,
             assunto, legenda, imagem, imagem_prompt
      from post_etapa_log where post_id = ${postId} order by created_at asc`;
  } catch {
    // banco sem a 0024: o histórico continua, só sem o conteúdo de cada etapa
    try {
      return await sql<PassoHistorico[]>`
        select de, para, quem, motivo, created_at as quando
        from post_etapa_log where post_id = ${postId} order by created_at asc`;
    } catch {
      return [];
    }
  }
}

/** o histórico de vários cards de uma vez, para a tela do quadro */
export async function historicoDosCards(
  postIds: string[]
): Promise<Map<string, PassoHistorico[]>> {
  const mapa = new Map<string, PassoHistorico[]>();
  if (postIds.length === 0) return mapa;
  const guardar = (l: PassoHistorico & { post_id: string }) => {
    const lista = mapa.get(l.post_id) ?? [];
    lista.push({
      de: l.de,
      para: l.para,
      quem: l.quem,
      motivo: l.motivo,
      quando: l.quando,
      assunto: l.assunto ?? null,
      legenda: l.legenda ?? null,
      imagem: l.imagem ?? null,
      imagem_prompt: l.imagem_prompt ?? null,
    });
    mapa.set(l.post_id, lista);
  };
  try {
    const linhas = await sql<(PassoHistorico & { post_id: string })[]>`
      select post_id, de, para, quem, motivo, created_at as quando,
             assunto, legenda, imagem, imagem_prompt
      from post_etapa_log where post_id = any(${postIds}) order by created_at asc`;
    for (const l of linhas) guardar(l);
  } catch {
    // banco sem a 0024: mostra a passagem, sem o conteúdo de cada etapa
    try {
      const linhas = await sql<(PassoHistorico & { post_id: string })[]>`
        select post_id, de, para, quem, motivo, created_at as quando
        from post_etapa_log where post_id = any(${postIds}) order by created_at asc`;
      for (const l of linhas) guardar(l);
    } catch {
      // sem histórico a tela só mostra a etapa atual
    }
  }
  return mapa;
}
