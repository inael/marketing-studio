// Rodízio de produtos: a casa fala de TODOS os produtos, não só do preferido.
//
// A IT Booster vende vários produtos (UseTokia, JetSend, SimplesZap...) e o
// feed dela precisa apresentar todos. Sem regra, o modelo escolhe sozinho a
// cada dia, e escolha livre não é justa: ele repete o que soa melhor e dois
// ou três produtos nunca aparecem. Ninguém percebe, porque cada post isolado
// parece correto; o buraco só existe no conjunto.
//
// A regra aqui é a mais simples que distribui de verdade: fala do produto que
// está há mais tempo sem aparecer. Produto nunca publicado vem antes de todos,
// porque o pior caso é o lançamento que nunca foi anunciado. Empate resolve
// por ordem alfabética, para a função ser determinística e testável: duas
// execuções com o mesmo histórico escolhem o mesmo produto.
//
// Regra pura de propósito: recebe o histórico pronto e não toca no banco.
// Quem chama carrega os dados e grava o resultado.

export type Produto = {
  /** slug da marca do produto, gravado no post para o rodízio do dia seguinte */
  slug: string;
  nome: string;
  /** o que o produto faz, em uma frase; vira contexto do gerador */
  descricao: string;
};

/** quando cada produto apareceu pela última vez; ausente = nunca apareceu */
export type HistoricoProdutos = Record<string, Date | string | null | undefined>;

function instante(v: Date | string | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const d = v instanceof Date ? v : new Date(v);
  const t = d.getTime();
  return Number.isFinite(t) ? t : null;
}

/**
 * O próximo produto da fila, ou null se não há produto algum.
 *
 * Ordena por "há quanto tempo não aparece": nunca publicado primeiro, depois
 * do mais antigo para o mais recente, e empate pelo slug.
 */
export function proximoProduto(produtos: Produto[], historico: HistoricoProdutos = {}): Produto | null {
  return proximosProdutos(produtos, historico, 1)[0] ?? null;
}

/**
 * Os `quantos` próximos produtos, sem repetir no mesmo lote.
 *
 * Duas vagas de portfólio no mesmo dia falando do mesmo produto seria pior do
 * que uma vaga só: por isso o lote nunca repete. Pedindo mais vagas do que
 * existem produtos, devolve só o que há.
 */
export function proximosProdutos(
  produtos: Produto[],
  historico: HistoricoProdutos = {},
  quantos = 1,
): Produto[] {
  if (quantos <= 0) return [];

  const fila = [...produtos].sort((a, b) => {
    const ta = instante(historico[a.slug]);
    const tb = instante(historico[b.slug]);
    // nunca publicado tem prioridade máxima
    if (ta === null && tb !== null) return -1;
    if (tb === null && ta !== null) return 1;
    if (ta !== null && tb !== null && ta !== tb) return ta - tb;
    return a.slug.localeCompare(b.slug);
  });

  return fila.slice(0, quantos);
}
