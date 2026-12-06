import { sql } from "./db";
import type { CicloManual } from "./ciclo";

type Linha = {
  id: string;
  inicio: string;
  fim: string;
  posts_alvo: number | null;
  criado_por: string | null;
  motivo: string | null;
};

export type CicloAvulso = CicloManual & { id: string; criadoPor: string | null; motivo: string | null };

const daLinha = (l: Linha): CicloAvulso => ({
  id: l.id,
  inicio: new Date(l.inicio),
  fim: new Date(l.fim),
  postsAlvo: l.posts_alvo,
  criadoPor: l.criado_por,
  motivo: l.motivo,
});

/**
 * Ciclos avulsos que ainda podem valer agora.
 *
 * Traz uma janela larga em volta do instante, em vez de só os que cercam
 * `agora`: a tela precisa saber tanto do que está correndo quanto do que acabou
 * de encerrar, para não trocar de assunto no segundo em que o ciclo fecha.
 */
export async function ciclosAvulsosRecentes(agora = new Date()): Promise<CicloAvulso[]> {
  const rows = await sql<Linha[]>`
    select id, inicio, fim, posts_alvo, criado_por, motivo
    from ciclos
    where cancelado_em is null
      and fim   > ${new Date(agora.getTime() - 12 * 3600_000).toISOString()}
      and inicio < ${new Date(agora.getTime() + 12 * 3600_000).toISOString()}
    order by inicio desc
    limit 20`;
  return rows.map(daLinha);
}

export async function criarCicloAvulso(input: {
  inicio: Date;
  fim: Date;
  postsAlvo?: number | null;
  criadoPor?: string | null;
  motivo?: string | null;
}): Promise<CicloAvulso> {
  const [l] = await sql<Linha[]>`
    insert into ciclos (inicio, fim, posts_alvo, criado_por, motivo)
    values (${input.inicio.toISOString()}, ${input.fim.toISOString()},
            ${input.postsAlvo ?? null}, ${input.criadoPor ?? null}, ${input.motivo ?? null})
    returning id, inicio, fim, posts_alvo, criado_por, motivo`;
  return daLinha(l);
}

/** encerra um ciclo avulso que esteja correndo; devolve quantos parou */
export async function cancelarCicloAvulso(id: string): Promise<number> {
  const r = await sql`update ciclos set cancelado_em = now() where id = ${id} and cancelado_em is null returning id`;
  return r.length;
}
