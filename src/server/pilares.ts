// Pilares de conteúdo: sobre o que esta marca fala, e em que proporção.
//
// Antes, a pauta nascia de duas fontes na proporção 2 para 1, escrita no
// código. A marca não tinha como dizer "quero falar mais dos meus serviços e
// menos de notícia", e nada garantia variedade: oito pautas de notícia
// seguidas eram um resultado possível que ninguém percebia.
//
// A pesquisa de mercado (ver .specs/features/pilares-de-conteudo/spec.md)
// converge em 3 a 5 pilares por marca, nunca mais, porque acima disso a
// mensagem dilui.
//
// A divisão entre FIXO e DINÂMICO é a parte que mais importa aqui. Pilar fixo
// tira o assunto do que já sabemos da empresa e funciona em qualquer dia.
// Pilar dinâmico depende de haver sinal lá fora, e quando não há, a vaga fica
// vazia de propósito: pauta de notícia inventada é o pior resultado possível,
// porque parece informação e não é.

export type TipoPilar = "fixo" | "dinamico";

export type Pilar = {
  chave: string;
  nome: string;
  tipo: TipoPilar;
  /** proporção, não cota: peso 2 recebe o dobro de vagas de um peso 1 */
  peso: number;
  descricao: string;
  ativo: boolean;
  ordem: number;
};

/** o limite que a pesquisa recomenda; passar disso dilui a mensagem da marca */
export const MAX_PILARES = 5;

/**
 * O esqueleto de fábrica. Toda marca começa com ele e edita depois.
 *
 * Serviço e Notícia pesam 2 porque são os dois extremos que sustentam o feed:
 * um diz o que a empresa faz, o outro mostra que ela está no presente. Prova
 * pesa 1 porque caso de sucesso em excesso vira autoelogio. Bastidor pesa 1 e
 * é o que atende ao "conteúdo feito por gente" que o relatório do Sprout
 * aponta como prioridade do público em 2026.
 */
export const PILARES_PADRAO: Pilar[] = [
  {
    chave: "servico",
    nome: "Serviço",
    tipo: "fixo",
    peso: 2,
    descricao: "o que a empresa vende, explicado para quem ainda não conhece",
    ativo: true,
    ordem: 1,
  },
  {
    chave: "prova",
    nome: "Prova",
    tipo: "fixo",
    peso: 1,
    descricao: "caso de sucesso, número alcançado, depoimento de cliente",
    ativo: true,
    ordem: 2,
  },
  {
    chave: "bastidor",
    nome: "Bastidor",
    tipo: "fixo",
    peso: 1,
    descricao: "o time, a rotina, o influencer da marca: a parte humana",
    ativo: true,
    ordem: 3,
  },
  {
    chave: "noticia",
    nome: "Notícia",
    tipo: "dinamico",
    peso: 2,
    descricao: "o que aconteceu no setor, ligado ao que a empresa faz",
    ativo: true,
    ordem: 4,
  },
  {
    chave: "concorrente",
    nome: "Concorrente",
    tipo: "dinamico",
    peso: 1,
    descricao: "o que rendeu na conta de quem disputa o mesmo público",
    ativo: true,
    ordem: 5,
  },
];

export type Vaga = { pilar: Pilar; vagas: number };

/**
 * Reparte as vagas do ciclo entre os pilares, na proporção dos pesos.
 *
 * Usa maiores restos (o mesmo método de distribuição de cadeiras): reparte o
 * piso de cada um e entrega a sobra a quem ficou com o maior resto. Arredondar
 * cada um por conta daria soma diferente do total, e o ciclo publicaria mais
 * ou menos posts do que o configurado.
 *
 * O desempate é pelo maior peso e, persistindo, pela ordem que a marca
 * definiu: assim a mesma configuração sempre produz a mesma distribuição, em
 * vez de depender da ordem em que o banco devolveu as linhas.
 *
 * `ultimaVez` conserta o que essa estabilidade causava sozinha. Com 2 vagas e
 * três pilares de peso 2, os três empatam no resto e a sobra ia sempre para os
 * dois de menor ordem; o terceiro NUNCA era sorteado, em nenhum dia. Medido em
 * 11/12/2026: o pilar Portfólio da itbooster, recém-criado com peso 2 e ordem
 * 5, não produziu um único post em quinze pautas geradas.
 *
 * Passando quando cada pilar foi usado pela última vez, a sobra vai primeiro a
 * quem está calado há mais tempo. É o mesmo princípio do rodízio de produtos:
 * distribuição estável não é distribuição justa quando sempre perde o mesmo.
 * Sem o mapa, o comportamento é o de antes.
 */
export type UltimaVezPorPilar = Record<string, Date | string | null | undefined>;

export function distribuir(
  pilares: Pilar[],
  total: number,
  ultimaVez: UltimaVezPorPilar = {},
): Vaga[] {
  const ativos = pilares
    .filter((p) => p.ativo && p.peso > 0)
    .sort((a, b) => b.peso - a.peso || a.ordem - b.ordem);

  if (ativos.length === 0 || total <= 0) return [];

  const somaPesos = ativos.reduce((s, p) => s + p.peso, 0);
  const exatos = ativos.map((p) => ({ pilar: p, exato: (p.peso / somaPesos) * total }));

  const vagas = exatos.map((e) => ({ pilar: e.pilar, vagas: Math.floor(e.exato) }));
  let sobra = total - vagas.reduce((s, v) => s + v.vagas, 0);

  // A sobra vai para quem tem o maior resto. No empate, entra primeiro quem
  // está calado há mais tempo; pilar nunca usado tem prioridade máxima. Só
  // depois disso vale a ordem, que mantém o resultado determinístico.
  const quando = (chave: string): number | null => {
    const v = ultimaVez[chave];
    if (v === null || v === undefined) return null;
    const t = (v instanceof Date ? v : new Date(v)).getTime();
    return Number.isFinite(t) ? t : null;
  };

  const porResto = exatos
    .map((e, i) => ({ i, resto: e.exato - Math.floor(e.exato), visto: quando(e.pilar.chave) }))
    .sort((a, b) => {
      if (b.resto !== a.resto) return b.resto - a.resto;
      if (a.visto === null && b.visto !== null) return -1;
      if (b.visto === null && a.visto !== null) return 1;
      if (a.visto !== null && b.visto !== null && a.visto !== b.visto) return a.visto - b.visto;
      return a.i - b.i;
    });

  for (const { i } of porResto) {
    if (sobra <= 0) break;
    vagas[i].vagas++;
    sobra--;
  }

  return vagas.filter((v) => v.vagas > 0);
}

/** quantas vagas do ciclo dependem de achar sinal lá fora */
export function vagasDinamicas(vagas: Vaga[]): number {
  return vagas.filter((v) => v.pilar.tipo === "dinamico").reduce((s, v) => s + v.vagas, 0);
}

/** o pilar fixo de maior peso, para cobrir vaga dinâmica que ficou sem sinal */
export function fixoDeReserva(pilares: Pilar[]): Pilar | null {
  const fixos = pilares
    .filter((p) => p.ativo && p.tipo === "fixo" && p.peso > 0)
    .sort((a, b) => b.peso - a.peso || a.ordem - b.ordem);
  return fixos[0] ?? null;
}

export type ProblemaPilar = { nivel: "erro" | "aviso"; texto: string };

/** o que há de errado com o conjunto, para a tela avisar sem impedir */
export function conferirPilares(pilares: Pilar[]): ProblemaPilar[] {
  const problemas: ProblemaPilar[] = [];
  const ativos = pilares.filter((p) => p.ativo);

  if (ativos.length === 0) {
    problemas.push({
      nivel: "erro",
      texto: "sem nenhum pilar ativo não há como decidir sobre o que escrever",
    });
  }
  if (ativos.length > MAX_PILARES) {
    problemas.push({
      nivel: "aviso",
      texto: `${ativos.length} pilares ativos: acima de ${MAX_PILARES} a mensagem da marca começa a diluir`,
    });
  }
  if (ativos.length > 0 && ativos.every((p) => p.peso <= 0)) {
    problemas.push({
      nivel: "erro",
      texto: "todos os pilares ativos estão com peso zero: nenhuma vaga seria distribuída",
    });
  }
  if (ativos.length > 0 && !ativos.some((p) => p.tipo === "fixo")) {
    problemas.push({
      nivel: "aviso",
      texto:
        "só pilares dinâmicos: em dia sem sinal nenhum a marca não publica nada. " +
        "Um pilar fixo serve de reserva",
    });
  }
  return problemas;
}

/**
 * O nome legível de um pilar, a partir da chave gravada no post.
 *
 * O quadro mostra cards de várias marcas de uma vez, e cada marca tem a sua
 * lista de pilares no banco; buscar uma por uma só para escrever "Serviço" no
 * chip custaria uma consulta por marca. Como as chaves são as mesmas em todo
 * lugar, o rótulo sai daqui, e uma chave desconhecida vira ela mesma com a
 * inicial maiúscula em vez de sumir da tela.
 */
export function nomeDoPilar(chave: string | null | undefined): string {
  if (!chave) return "";
  const padrao = PILARES_PADRAO.find((p) => p.chave === chave);
  if (padrao) return padrao.nome;
  if (chave === "portfolio") return "Portfólio";
  return chave ? chave.charAt(0).toUpperCase() + chave.slice(1) : "";
}
