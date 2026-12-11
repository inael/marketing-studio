// Os produtos da casa, vistos pela marca que fala deles.
//
// A IT Booster é a única marca que tem portfólio: as outras marcas do estúdio
// SÃO os produtos dela. Então "o portfólio da IT Booster" não é uma tabela
// nova, é a lista das outras marcas ativas. Isso tem uma consequência boa:
// quando um produto novo entra no estúdio, ele entra no rodízio sozinho, sem
// ninguém cadastrar nada em dois lugares.
//
// O histórico vem dos próprios posts: a coluna `assunto` guarda o slug do
// produto de que o post falou. É o que permite a próxima execução saber quem
// está há mais tempo calado, inclusive depois de um deploy.

import { sql } from "./db";
import { contextoDaMarca } from "./dossie";
import type { Produto, HistoricoProdutos } from "./rodizio-produtos";

/** a chave do pilar que faz o rodízio; o automation reconhece por ela */
export const CHAVE_PORTFOLIO = "portfolio";

/**
 * Os produtos sobre os quais esta marca pode falar: as outras marcas ativas.
 *
 * Marca inativa fica de fora porque produto desligado não deve ganhar post.
 * A descrição usa o mesmo dossiê que a própria marca do produto usa, então a
 * IT Booster fala do UseTokia com as palavras que o UseTokia escolheu para si.
 */
export async function produtosDaCasa(brandId: string): Promise<Produto[]> {
  try {
    const linhas = await sql<
      { slug: string; nome: string; site_url: string | null; descricao: string | null; tom_voz: string | null; dossie: unknown }[]
    >`select slug, nome, site_url, descricao, tom_voz, dossie
        from brands
       where ativo = true and id <> ${brandId}
       order by slug`;

    return linhas.map((b) => ({
      slug: b.slug,
      nome: b.nome,
      descricao: contextoDaMarca({
        nome: b.nome,
        site_url: b.site_url,
        tom_voz: b.tom_voz,
        descricao: b.descricao,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        dossie: (b.dossie ?? null) as any,
      }),
    }));
  } catch {
    // sem portfólio o pilar fica sem vaga preenchida, e isso é dito em voz
    // alta por quem chama: é melhor do que derrubar o plano inteiro do dia
    return [];
  }
}

/**
 * Quando cada produto apareceu pela última vez numa publicação desta marca.
 *
 * Conta rascunho também, de propósito: o post de hoje ainda não publicado já
 * ocupou a vaga daquele produto, e repetir amanhã seria desperdício. Post
 * apagado não conta, porque assunto que foi descartado não chegou a ninguém.
 */
export async function ultimaVezPorProduto(brandId: string): Promise<HistoricoProdutos> {
  try {
    const linhas = await sql<{ produto_slug: string; quando: Date }[]>`
      select produto_slug, max(created_at) as quando
        from posts
       where brand_id = ${brandId}
         and produto_slug is not null
         and deleted_at is null
       group by produto_slug`;

    const fora: HistoricoProdutos = {};
    for (const l of linhas) fora[l.produto_slug] = l.quando;
    return fora;
  } catch {
    // sem histórico o rodízio começa do zero: ordem alfabética, sem repetir
    // dentro do mesmo lote. Pior que o ideal, mas nunca errado.
    return {};
  }
}

/**
 * Quando cada pilar desta marca recebeu vaga pela última vez.
 *
 * Alimenta o desempate de `distribuir`. Sem isso, pilares empatados em peso
 * são sorteados sempre na mesma ordem e o último da fila nunca produz.
 *
 * Conta rascunho, porque a vaga já foi ocupada mesmo que o post ainda não
 * tenha saído. Post apagado não conta: a vaga foi devolvida.
 */
export async function ultimaVezPorPilar(brandId: string): Promise<Record<string, Date>> {
  try {
    const linhas = await sql<{ pilar: string; quando: Date }[]>`
      select pilar, max(created_at) as quando
        from posts
       where brand_id = ${brandId}
         and pilar is not null
         and deleted_at is null
       group by pilar`;

    const fora: Record<string, Date> = {};
    for (const l of linhas) fora[l.pilar] = l.quando;
    return fora;
  } catch {
    // sem histórico o desempate volta a ser por ordem: o comportamento antigo
    return {};
  }
}
