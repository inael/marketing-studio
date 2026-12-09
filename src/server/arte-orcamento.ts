// Quanto a arte automática pode gastar. Regra pura, sem banco e sem rede.
//
// Mora separado porque é a única parte do sistema que gasta dinheiro sem
// ninguém olhando, e porque a aritmética do limite é exatamente o tipo de
// coisa que se escreve errado uma vez e ninguém revisa: um `<=` no lugar de
// `<`, um teto aplicado por marca em vez de por execução, e a conta do mês
// chega diferente do que se combinou.

export const CREDITO_POR_IMAGEM = 2;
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
}): Orcamento {
  const piso = numeroOu(entrada.piso, PISO_SALDO_PADRAO);
  const teto = numeroOu(entrada.teto, TETO_CREDITOS_PADRAO);

  if (!entrada.ligada) return { restante: 0, piso, saldo: null, motivo: "arte_automatica desligada" };
  if (entrada.precisaLogin || entrada.saldo === null) {
    return { restante: 0, piso, saldo: null, motivo: "assinatura não conectada" };
  }

  const disponivel = entrada.saldo - piso;
  if (disponivel <= 0) {
    return { restante: 0, piso, saldo: entrada.saldo, motivo: `saldo ${entrada.saldo} no piso de ${piso}` };
  }
  return { restante: Math.min(teto, disponivel), piso, saldo: entrada.saldo };
}

/** cabe mais uma imagem no que resta? */
export function cabeOutraImagem(restante: number): boolean {
  return restante >= CREDITO_POR_IMAGEM;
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
