// Quanto a arte automática pode gastar. Regra pura, sem banco e sem rede.
//
// Mora separado porque é a única parte do sistema que gasta dinheiro sem
// ninguém olhando, e porque a aritmética do limite é exatamente o tipo de
// coisa que se escreve errado uma vez e ninguém revisa: um `<=` no lugar de
// `<`, um teto aplicado por marca em vez de por execução, e a conta do mês
// chega diferente do que se combinou.

export const CREDITO_POR_IMAGEM = 2;

/**
 * Com que nome a automação assina o consumo no registro de uso.
 *
 * Existe para separar o gasto do robô do gasto de quem está na tela. O teto
 * diário limita só o robô: se contasse a arte que uma pessoa pediu, uma tarde
 * de trabalho manual desligaria a automação do dia seguinte sem explicação.
 */
export const PERSONA_AUTOMACAO = "automacao";
export const TETO_CREDITOS_PADRAO = 20;
export const PISO_SALDO_PADRAO = 100;

export type Orcamento = {
  /** créditos que ainda podem ser gastos nesta execução */
  restante: number;
  piso: number;
  saldo: number | null;
  /** por que não pode gastar, quando restante é zero */
  motivo?: string;
};

/**
 * Decide o orçamento da execução a partir do saldo e da configuração.
 *
 * Duas travas, com propósitos diferentes:
 *
 * - **teto**: quanto esta execução pode gastar. Protege contra o acúmulo:
 *   oito marcas, alguns rascunhos cada, todo dia.
 * - **piso**: saldo que a automação não encosta. Protege a pessoa, não a
 *   fatura. Robô que consome o plano até o fim deixa quem está na tela sem
 *   poder gerar a arte que precisa agora.
 *
 * Desligada por padrão: `arte_automatica` tem de ser "on". Gerar gasto sem
 * alguém ter pedido explicitamente é surpresa na fatura.
 */
export function orcamentoDeArte(entrada: {
  ligada: boolean;
  saldo: number | null;
  precisaLogin?: boolean;
  /** vem de Config, que guarda texto: "20", "" ou "abc" chegam aqui */
  teto?: number | string;
  piso?: number | string;
  /**
   * créditos que a automação já gastou hoje, somados do registro de uso.
   *
   * Sem isto o teto era por EXECUÇÃO, não por dia: duas rodadas no mesmo dia
   * (reexecução do cron, retry da plataforma, alguém chamando a rota à mão)
   * gastavam o teto duas vezes, e o limite combinado não era o limite real.
   */
  gastoHoje?: number;
}): Orcamento {
  const piso = numeroOu(entrada.piso, PISO_SALDO_PADRAO);
  const teto = numeroOu(entrada.teto, TETO_CREDITOS_PADRAO);
  const gasto = numeroOu(entrada.gastoHoje, 0);

  if (!entrada.ligada) return { restante: 0, piso, saldo: null, motivo: "arte_automatica desligada" };
  if (entrada.precisaLogin || entrada.saldo === null) {
    return { restante: 0, piso, saldo: null, motivo: "assinatura não conectada" };
  }

  const disponivel = entrada.saldo - piso;
  if (disponivel <= 0) {
    return { restante: 0, piso, saldo: entrada.saldo, motivo: `saldo ${entrada.saldo} no piso de ${piso}` };
  }

  // o teto é do DIA: o que já saiu hoje não volta a caber
  const sobraDoTeto = teto - gasto;
  if (sobraDoTeto <= 0) {
    return {
      restante: 0,
      piso,
      saldo: entrada.saldo,
      motivo: `teto diário de ${teto} créditos já usado hoje (${gasto})`,
    };
  }

  return { restante: Math.min(sobraDoTeto, disponivel), piso, saldo: entrada.saldo };
}

/**
 * Quantos créditos a arte automática já consumiu hoje.
 *
 * Lê do registro de uso, que o gerador de imagem alimenta. Fica aqui perto da
 * regra, mas separada dela: a decisão continua pura e testável, e só esta
 * função toca o banco.
 *
 * Falha devolve 0, e isso é escolha consciente: se o registro está fora do ar,
 * o teto do dia volta a valer como teto da execução, que é o comportamento
 * antigo. Pior do que o ideal, melhor do que não gerar arte nenhuma, e o piso
 * de saldo continua protegendo o plano de qualquer jeito.
 */
export async function gastoDeArteHoje(sql: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (strings: TemplateStringsArray, ...args: any[]): Promise<any>;
}): Promise<number> {
  try {
    const r = await sql`select coalesce(sum(credits), 0)::int as total
                          from usage_events
                         where tipo = 'imagem'
                           and persona = ${PERSONA_AUTOMACAO}
                           and created_at >= date_trunc('day', now())`;
    const total = Number(r?.[0]?.total ?? 0);
    return Number.isFinite(total) && total >= 0 ? total : 0;
  } catch {
    return 0;
  }
}

/** cabe mais uma imagem no que resta? */
export function cabeOutraImagem(restante: number): boolean {
  return restante >= CREDITO_POR_IMAGEM;
}

/**
 * Teto diário do desvio pelo OpenRouter, em imagens.
 *
 * Contado em imagens e não em dólar de propósito: o preço por imagem muda com
 * o modelo escolhido em Config, e um teto em dólar daria a falsa impressão de
 * controle fino sobre um número que só se conhece depois da chamada. Vinte
 * imagens por dia, a US$ 0,036 cada, são setenta e dois centavos — o bastante
 * para o dia inteiro de oito marcas, e longe do limite duro de US$ 20 que a
 * própria chave do OpenRouter carrega.
 */
export const TETO_OR_DIA_PADRAO = 20;

/** o prefixo que separa a arte do desvio no registro de consumo */
export const MARCA_OPENROUTER = "openrouter:";

/** quantas imagens o desvio já gerou hoje, para o teto acima valer de verdade */
export async function imagensOpenRouterHoje(sql: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (strings: TemplateStringsArray, ...args: any[]): Promise<any>;
}): Promise<number> {
  try {
    const r = await sql`select count(*)::int as total
                          from usage_events
                         where tipo = 'imagem'
                           and model like ${MARCA_OPENROUTER + "%"}
                           and created_at >= date_trunc('day', now())`;
    const total = Number(r?.[0]?.total ?? 0);
    return Number.isFinite(total) && total >= 0 ? total : 0;
  } catch {
    // mesma escolha de `gastoDeArteHoje`: registro fora do ar não pode parar a
    // produção, e o limite da chave segue valendo do lado do OpenRouter
    return 0;
  }
}

/**
 * Teto e piso vêm de texto digitado em Config, então "abc", "" e "-5" chegam
 * aqui. Valor inválido cai no padrão em vez de virar NaN: NaN em comparação é
 * sempre falso, e o limite deixaria de limitar justamente por causa de um
 * campo mal preenchido.
 */
function numeroOu(v: unknown, padrao: number): number {
  // Campo VAZIO é campo não preenchido, e não zero. `Number("")` devolve 0, e
  // esse 0 é perigoso em dois lugares: piso 0 autoriza consumir o plano até o
  // fim, e foi assim que este teste nasceu falhando. Teto 0, quando digitado de
  // propósito, continua valendo como pausa.
  if (v === null || v === undefined) return padrao;
  if (typeof v === "string" && v.trim() === "") return padrao;
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : padrao;
}
