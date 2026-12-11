// Quando o estudo do site deve acontecer sozinho.
//
// O desenho antigo era manual: alguém cadastrava a marca e precisava lembrar
// de clicar em "ler o site". Ninguém lembrava. Em 11/12/2026 as sete marcas
// de produto da casa tinham site cadastrado e dossiê vazio, e isso travava
// tudo que vem depois: sem dossiê o gerador se recusa a escrever (para não
// inventar produto), e sem dossiê a página da marca não tem o que dizer.
//
// O botão não era o problema; depender dele era. Agora cadastrar a marca com
// um site JÁ É o pedido de leitura, e esta função decide se vale ler de novo.
//
// Regra pura: não toca no banco nem na rede. Recebe o estado da marca e o
// relógio, devolve a decisão e o motivo. O motivo existe para a tela e o log
// poderem dizer por que não leram, em vez de ficarem em silêncio.

/** quanto tempo um dossiê vale antes de valer a pena reler o mesmo site */
export const VALIDADE_PADRAO_HORAS = 24 * 30;

export type EstadoDoDossie = {
  site_url?: string | null;
  /** o dossiê já gravado, se houver */
  temDossie: boolean;
  /** quando o estudo rodou pela última vez */
  dossie_em?: Date | string | null;
  /** de qual endereço o dossiê atual saiu */
  dossie_fonte?: string | null;
};

export type Decisao = { estudar: boolean; motivo: string };

function normalizar(url: string | null | undefined): string {
  return (url ?? "").trim().replace(/\/+$/, "").toLowerCase();
}

function horasDesde(v: Date | string | null | undefined, agora: Date): number | null {
  if (v === null || v === undefined) return null;
  const d = v instanceof Date ? v : new Date(v);
  const t = d.getTime();
  if (!Number.isFinite(t)) return null;
  return (agora.getTime() - t) / 36e5;
}

/**
 * Decide se esta marca deve ter o site lido agora.
 *
 * Lê quando: não há site nenhum gravado (não), não há dossiê (sim), o site
 * mudou desde o último estudo (sim, o dossiê é de outra empresa), ou o dossiê
 * passou da validade (sim, o site mudou e ninguém avisou).
 *
 * O cooldown é o que substitui a trava antiga de publicabilidade: ele impede
 * o gasto repetido sem impedir a preparação, que era o efeito indesejado.
 */
export function precisaEstudar(
  e: EstadoDoDossie,
  agora: Date = new Date(),
  validadeHoras: number = VALIDADE_PADRAO_HORAS,
): Decisao {
  const site = normalizar(e.site_url);
  if (!site) return { estudar: false, motivo: "marca sem site cadastrado" };
  if (!e.temDossie) return { estudar: true, motivo: "marca ainda não tem dossiê" };

  const fonte = normalizar(e.dossie_fonte);
  if (fonte && fonte !== site) {
    return { estudar: true, motivo: `o site mudou de ${e.dossie_fonte} para ${e.site_url}` };
  }

  const horas = horasDesde(e.dossie_em, agora);
  if (horas === null) return { estudar: true, motivo: "dossiê sem data de leitura" };
  if (horas >= validadeHoras) {
    return { estudar: true, motivo: `o dossiê tem ${Math.floor(horas / 24)} dias` };
  }

  return { estudar: false, motivo: "o dossiê está em dia" };
}
