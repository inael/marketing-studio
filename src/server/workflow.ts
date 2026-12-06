import { sql } from "./db";
import { getPost } from "./posts";
import { auditar, usuarioAtual } from "./permissoes";
import { transicionar } from "./post-estado";

// Workflow da operação com agentes e supervisão humana (docs/fluxo-workflow.md).
// A etapa vale só enquanto o post é rascunho (status draft). O status de publicação segue o de sempre.
export const ETAPAS = [
  "entrada",
  "adaptacao",
  "redacao",
  "revisao_copy",
  "aprovacao_copy",
  "design",
  "revisao_arte",
  "aprovacao_arte",
  "pronta",
] as const;
export type Etapa = (typeof ETAPAS)[number];

export const TRILHAS = ["organico", "pago"] as const;
export type Trilha = (typeof TRILHAS)[number];

export const ROTULO_TRILHA: Record<Trilha, string> = { organico: "Orgânico", pago: "Pago" };

export const ROTULO_ETAPA: Record<Etapa, string> = {
  entrada: "Entrada",
  adaptacao: "Adaptação",
  redacao: "Redação",
  revisao_copy: "Revisão de marca (copy)",
  aprovacao_copy: "Aprovação da copy",
  design: "Design",
  revisao_arte: "Revisão de marca (arte)",
  aprovacao_arte: "Aprovação da arte",
  pronta: "Pronta",
};

// Quem faz cada etapa, pelo nome do agente do desenho (número entre parênteses).
export function quemFaz(etapa: Etapa, trilha: Trilha): string {
  switch (etapa) {
    case "entrada":
      return "Orquestrador (1) e Tendências (2)";
    case "adaptacao":
      return "Tendências (2)";
    case "redacao":
      return trilha === "pago" ? "Redator de anúncios (7)" : "Estrategista editorial (4)";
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

// Regra única: o que cada ação faz em cada etapa, e quais papéis podem fazer.
function regra(etapa: Etapa, acao: AcaoEtapa, trilha: Trilha): Regra | null {
  const supervisorCopy = trilha === "pago" ? "supervisor_midia" : "supervisor_conteudo";
  switch (etapa) {
    case "entrada":
      return acao === "avancar" ? { para: "adaptacao", papeis: EQUIPE, exigeMotivo: false } : null;
    case "adaptacao":
      return acao === "avancar" ? { para: "redacao", papeis: EQUIPE, exigeMotivo: false } : null;
    case "redacao":
      return acao === "avancar" ? { para: "revisao_copy", papeis: EQUIPE, exigeMotivo: false } : null;
    case "revisao_copy":
      if (acao === "avancar") return { para: "aprovacao_copy", papeis: EQUIPE, exigeMotivo: false };
      if (acao === "devolver") return { para: "redacao", papeis: EQUIPE, exigeMotivo: true };
      return null;
    case "aprovacao_copy":
      if (acao === "aprovar") return { para: "design", papeis: ["gestor", supervisorCopy], exigeMotivo: false };
      if (acao === "devolver") return { para: "redacao", papeis: ["gestor", supervisorCopy], exigeMotivo: true };
      return null;
    case "design":
      return acao === "avancar" ? { para: "revisao_arte", papeis: EQUIPE, exigeMotivo: false } : null;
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
export function acoesDaEtapa(etapa: Etapa): AcaoEtapa[] {
  const acoes: AcaoEtapa[] = ["avancar", "aprovar", "devolver"];
  return acoes.filter((a) => regra(etapa, a, "organico") !== null);
}

function ehEtapa(v: unknown): v is Etapa {
  return typeof v === "string" && (ETAPAS as readonly string[]).includes(v);
}
function ehTrilha(v: unknown): v is Trilha {
  return typeof v === "string" && (TRILHAS as readonly string[]).includes(v);
}

async function papelNaMarca(brandId: string): Promise<string | null> {
  const usuario = await usuarioAtual();
  if (!usuario) return null;
  const [v] = await sql<{ role: string }[]>`select role from brand_members where user_id = ${usuario} and brand_id = ${brandId}`;
  return v?.role ?? null;
}

export async function moverEtapa(postId: string, acao: AcaoEtapa, motivo?: string | null): Promise<ResultadoEtapa> {
  const p = await getPost(postId);
  if (!p || p.deleted_at) return { ok: false, error: "post não encontrado" };
  if (p.status !== "draft") return { ok: false, error: "esse post já saiu do rascunho; use a tela de Posts" };

  const [linha] = await sql<{ etapa: string; trilha: string; etapa_desde: string | null }[]>`
    select etapa, trilha, etapa_desde from posts where id = ${postId}`;
  const de = linha?.etapa;
  const trilha = linha?.trilha;
  if (!ehEtapa(de) || !ehTrilha(trilha)) return { ok: false, error: "etapa ou trilha inválida" };

  const r = regra(de, acao, trilha);
  if (!r) return { ok: false, error: "essa ação não existe nesta etapa" };

  const textoMotivo = (motivo ?? "").trim();
  if (r.exigeMotivo && !textoMotivo) return { ok: false, error: "escreva o motivo da devolução" };

  const papel = await papelNaMarca(p.brand_id);
  if (!papel) return { ok: false, error: "você não tem acesso a esta marca" };
  if (!r.papeis.includes(papel)) {
    return { ok: false, error: `seu papel (${papel}) não pode fazer isso nesta etapa` };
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

  // pronta = aprovado para agendar: o status de publicação passa a approved pelo ponto único de transição
  if (r.para === "pronta") {
    const t = await transicionar(postId, "approved", null, "aprovado no workflow");
    if (!t.ok) {
      await sql`update posts set etapa = ${de}, etapa_motivo = null,
        etapa_desde = ${linha?.etapa_desde ?? null} where id = ${postId}`;
      return { ok: false, error: t.motivo };
    }
  }

  try {
    await sql`insert into post_etapa_log (post_id, de, para, quem, motivo) values (${postId}, ${de}, ${r.para}, ${papel}, ${textoMotivo || null})`;
  } catch {
    // o registro não pode impedir a mudança já gravada
  }
  await auditar(`workflow.${acao}`, `${de} -> ${r.para}`, p.brand_id);
  return { ok: true, para: r.para };
}

/** coluna do quadro para um post: etapa (rascunho) ou status de publicação */
export type ColunaWorkflow =
  | "entrada"
  | "adaptacao"
  | "redacao"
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
  { key: "pauta", label: "Pauta", descricao: "acha o assunto e adapta ao público do produto" },
  { key: "criacao", label: "Criação", descricao: "escreve a copy e produz a arte" },
  { key: "supervisao", label: "Supervisão", descricao: "revisa a marca e aprova, ou devolve com motivo" },
  { key: "publicacao", label: "Publicação", descricao: "pronto, agendado e no ar" },
];

export const DEPARTAMENTO_DA_COLUNA: Record<ColunaWorkflow, Departamento> = {
  entrada: "pauta",
  adaptacao: "pauta",
  redacao: "criacao",
  design: "criacao",
  revisao: "supervisao",
  aprovacao: "supervisao",
  pronta: "publicacao",
  agendado: "publicacao",
  publicado: "publicacao",
  falhou: "publicacao",
};

// ---------------------------------------------------------------------------
// Prazo por etapa, em horas. É o relógio que o quadro mostra: quanto tempo a
// demanda ainda tem naquela etapa antes de virar atraso.
//
// Os números são um ponto de partida, não uma medição: ninguém rodou a operação
// tempo suficiente para ter média real. As etapas de agente (adaptação, revisão)
// são curtas porque são automáticas; as de gente (aprovação) são mais longas
// porque dependem de alguém abrir a tela. Ajuste conforme a operação andar.
// ---------------------------------------------------------------------------
export const PRAZO_ETAPA_H: Record<Etapa, number> = {
  entrada: 24,
  adaptacao: 6,
  redacao: 12,
  revisao_copy: 4,
  aprovacao_copy: 8,
  design: 12,
  revisao_arte: 4,
  aprovacao_arte: 8,
  pronta: 24,
};

export type EstadoPrazo = "no_prazo" | "atencao" | "estourado";

export type Prazo = {
  limiteISO: string;
  estado: EstadoPrazo;
  /** horas de prazo total da etapa, para a tela explicar o número */
  totalH: number;
};

/**
 * Quando esta demanda estoura o prazo da etapa, e como ela está agora.
 *
 * Devolve o INSTANTE LIMITE em ISO, não o tempo restante: quem renderiza a
 * contagem é o cliente, com o relógio dele. Mandar "faltam 3h" calculado no
 * servidor dessincroniza na hora e ainda quebra a hidratação.
 *
 * `atencao` começa no último quarto do prazo — perto o bastante para agir,
 * longe o bastante para não virar ruído.
 */
export function prazoDe(etapa: Etapa, etapaDesde: string | null | undefined, agora = new Date()): Prazo | null {
  const totalH = PRAZO_ETAPA_H[etapa];
  if (!totalH || !etapaDesde) return null;
  const inicio = new Date(etapaDesde).getTime();
  if (Number.isNaN(inicio)) return null;

  const limite = inicio + totalH * 3600_000;
  const restante = limite - agora.getTime();
  const estado: EstadoPrazo = restante <= 0 ? "estourado" : restante <= totalH * 3600_000 * 0.25 ? "atencao" : "no_prazo";

  return { limiteISO: new Date(limite).toISOString(), estado, totalH };
}

/** só as etapas em que alguém de carne e osso precisa decidir */
export function esperaHumano(etapa: Etapa): boolean {
  return etapa === "aprovacao_copy" || etapa === "aprovacao_arte";
}
