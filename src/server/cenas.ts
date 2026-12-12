import { sql } from "./db";

/**
 * As cenas de um card de stories: o roteiro e o storyboard dele.
 *
 * Por que isto vive no post e não numa tela à parte: o storyboard era um
 * formulário de passagem, e o roteiro morria junto com a aba. Sem as cenas
 * guardadas, não havia como aprovar o roteiro antes de gastar geração de
 * vídeo, nem devolver "a cena 3 não é isso" — só refazer tudo de fora.
 *
 * A cena é a unidade de trabalho do formato vertical: ela tem o que se vê
 * (vira prompt da imagem e depois do vídeo), o que se ouve e o que a câmera
 * faz. É assim que um roteiro é escrito fora daqui.
 */
export type Cena = {
  id: string;
  post_id: string;
  ordem: number;
  titulo: string;
  cena: string;
  narracao: string;
  movimento: string;
  frame_url: string | null;
  video_url: string | null;
  segundos: number | null;
  aceita: boolean;
};

type LinhaCena = Omit<Cena, "id"> & { id: string | number };
const normalizar = (c: LinhaCena): Cena => ({ ...c, id: String(c.id) });

export async function cenasDoPost(postId: string): Promise<Cena[]> {
  const linhas = await sql<LinhaCena[]>`
    select id, post_id, ordem, titulo, cena, narracao, movimento, frame_url, video_url, segundos, aceita
    from post_cena where post_id = ${postId} order by ordem`;
  return linhas.map(normalizar);
}

/**
 * As cenas de vários cards de uma vez, para o quadro.
 *
 * Uma consulta para o quadro inteiro, não uma por cartão: o quadro desenha até
 * duas dezenas de cards, e uma ida ao banco por card é como uma tela fica
 * lenta sem ninguém perceber onde.
 */
export async function cenasDosPosts(ids: string[]): Promise<Map<string, Cena[]>> {
  const mapa = new Map<string, Cena[]>();
  if (ids.length === 0) return mapa;
  const linhas = await sql<LinhaCena[]>`
    select id, post_id, ordem, titulo, cena, narracao, movimento, frame_url, video_url, segundos, aceita
    from post_cena where post_id = any(${ids}::uuid[]) order by post_id, ordem`;
  for (const l of linhas) {
    const lista = mapa.get(l.post_id) ?? [];
    lista.push(normalizar(l));
    mapa.set(l.post_id, lista);
  }
  return mapa;
}

export type CenaNova = {
  titulo?: string;
  cena?: string;
  narracao?: string;
  movimento?: string;
  segundos?: number | null;
};

/**
 * Troca o roteiro inteiro de um card.
 *
 * Apaga e regrava em vez de casar linha por linha: um roteiro reescrito pode
 * ter outra quantidade de cenas e outra ordem, e tentar casar "a cena 2 antiga
 * com a cena 2 nova" preservaria o quadro desenhado de uma cena que já não
 * existe. Perder os frames ao reescrever o roteiro é o comportamento certo:
 * eles ilustravam outro texto.
 */
export async function gravarRoteiro(postId: string, cenas: CenaNova[]): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`delete from post_cena where post_id = ${postId}`;
    for (const [i, c] of cenas.entries()) {
      await tx`insert into post_cena (post_id, ordem, titulo, cena, narracao, movimento, segundos)
        values (${postId}, ${i + 1}, ${c.titulo ?? ""}, ${c.cena ?? ""}, ${c.narracao ?? ""},
          ${c.movimento ?? ""}, ${c.segundos ?? null})`;
    }
  });
}

export type CenaPatch = Partial<
  Pick<Cena, "titulo" | "cena" | "narracao" | "movimento" | "frame_url" | "video_url" | "segundos" | "aceita">
>;

export async function atualizarCena(id: string, patch: CenaPatch): Promise<void> {
  const keys = Object.keys(patch);
  if (keys.length === 0) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await sql`update post_cena set ${sql(patch as any, ...keys)}, updated_at = now() where id = ${id}`;
}

/** o resumo que o card e o checklist precisam, sem carregar as cenas todas */
export type ResumoCenas = {
  total: number;
  comFrame: number;
  comVideo: number;
  aceitas: number;
  segundos: number;
};

export function resumirCenas(cenas: Cena[]): ResumoCenas {
  return {
    total: cenas.length,
    comFrame: cenas.filter((c) => c.frame_url).length,
    comVideo: cenas.filter((c) => c.video_url).length,
    aceitas: cenas.filter((c) => c.aceita).length,
    segundos: cenas.reduce((n, c) => n + (c.segundos ?? 0), 0),
  };
}
