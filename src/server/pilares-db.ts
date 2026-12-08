// Leitura e gravação dos pilares. A regra mora em `pilares.ts`, sem banco.

import { sql } from "./db";
import { PILARES_PADRAO, type Pilar } from "./pilares";

type Linha = Pilar & { id: number };

/**
 * Os pilares da marca, semeando o padrão na primeira vez.
 *
 * Semear aqui, e não só na criação da marca, é o que garante o P1.2 para as
 * oito marcas que já existiam antes desta funcionalidade: nenhuma delas pode
 * ficar sem pilar nenhum, porque sem pilar não há como decidir sobre o que
 * escrever.
 */
export async function pilaresDaMarca(brandId: string): Promise<Pilar[]> {
  let linhas: Linha[];
  try {
    linhas = await sql<Linha[]>`
      select chave, nome, tipo, peso, coalesce(descricao,'') as descricao, ativo, ordem
      from brand_pilares where brand_id = ${brandId} order by ordem, chave`;
  } catch {
    // antes da migração 0020 a tabela não existe: o padrão serve de resposta
    return PILARES_PADRAO;
  }

  if (linhas.length > 0) return linhas;

  await semearPadrao(brandId);
  return PILARES_PADRAO;
}

export async function semearPadrao(brandId: string): Promise<void> {
  try {
    for (const p of PILARES_PADRAO) {
      await sql`
        insert into brand_pilares (brand_id, chave, nome, tipo, peso, descricao, ativo, ordem)
        values (${brandId}, ${p.chave}, ${p.nome}, ${p.tipo}, ${p.peso}, ${p.descricao}, ${p.ativo}, ${p.ordem})
        on conflict (brand_id, chave) do nothing`;
    }
  } catch {
    // sem a tabela, a marca segue com o padrão em memória
  }
}

/**
 * Substitui o conjunto da marca pelo que veio da tela.
 *
 * Apaga e regrava dentro de uma transação porque a tela edita o conjunto
 * inteiro: remover um pilar é tão legítimo quanto mudar o peso dele, e um
 * update linha a linha deixaria órfão o que a pessoa tirou.
 */
export async function salvarPilares(brandId: string, pilares: Pilar[]): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`delete from brand_pilares where brand_id = ${brandId}`;
    for (const [i, p] of pilares.entries()) {
      await tx`
        insert into brand_pilares (brand_id, chave, nome, tipo, peso, descricao, ativo, ordem)
        values (${brandId}, ${p.chave}, ${p.nome}, ${p.tipo}, ${p.peso},
                ${p.descricao}, ${p.ativo}, ${p.ordem || i + 1})`;
    }
  });
}

/** quantos posts de cada pilar saíram de fato no período (P3.3) */
export async function distribuicaoReal(
  brandId: string,
  dias = 30
): Promise<Record<string, number>> {
  try {
    const linhas = await sql<{ pilar: string | null; n: number }[]>`
      select pilar, count(*)::int as n from posts
      where brand_id = ${brandId} and deleted_at is null
        and created_at > now() - (${dias} || ' days')::interval
      group by pilar`;
    return Object.fromEntries(linhas.map((l) => [l.pilar ?? "sem_pilar", Number(l.n)]));
  } catch {
    return {};
  }
}
