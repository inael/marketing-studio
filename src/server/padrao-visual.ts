// O padrão visual virando prompt. Sem dependência nenhuma, de propósito:
// `referencias.ts` abre banco no topo, e esta regra precisa ser testável sem
// subir o app (mesmo motivo de `etapas.ts` morar separado de `workflow.ts`).

/** o mínimo que esta regra precisa saber de uma referência */
export type NotaDeReferencia = { nota: string | null };

/**
 * O pedaço de prompt que carrega o padrão visual.
 *
 * As notas mandam, não as imagens, e isso é uma limitação real do caminho de
 * geração desta casa: o modelo recebe texto. Uma referência sem nota não guia
 * nada; ela serve para a pessoa comparar o resultado depois.
 *
 * Por isso a função devolve vazio quando nenhuma referência tem nota, em vez de
 * montar uma frase oca do tipo "siga as 6 referências". Frase que promete o que
 * não entrega é pior que silêncio: ela faz acreditar que o padrão foi aplicado.
 */
export function trechoDoPadraoVisual(
  refs: NotaDeReferencia[],
  rotuloDoPilar: string | null
): string {
  const notas = refs
    .map((r) => r.nota?.trim())
    .filter((n): n is string => Boolean(n))
    // a mesma nota repetida em duas referências não vale duas vezes no prompt
    .filter((n, i, todas) => todas.indexOf(n) === i);
  if (notas.length === 0) return "";
  const alvo = rotuloDoPilar ? `para post do tipo ${rotuloDoPilar}` : "desta marca";
  return (
    `PADRÃO VISUAL ${alvo}, que as peças anteriores seguem e esta tem de seguir: ` +
    `${notas.map((n) => n.replace(/[.;]\s*$/, "")).join("; ")}.`
  );
}

/** quantas referências não chegam ao prompt porque ninguém disse o que elas ensinam */
export function referenciasMudas(refs: NotaDeReferencia[]): number {
  return refs.filter((r) => !r.nota?.trim()).length;
}
