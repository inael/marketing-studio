// Uma marca pode receber trabalho automático? (spec: R2)
//
// Em quatro meses o sistema gerou 43 rascunhos e publicou 1 post, porque sete
// das oito marcas não têm por onde publicar e ninguém avisava a produção. Cada
// pauta gerada para uma dessas marcas é crédito de LLM gasto em conteúdo que
// não tem saída.
//
// A regra vive aqui, sozinha e pura, por dois motivos: para ser testável sem
// banco, e para que autopilot, cron de plano e fila de agentes consultem a
// MESMA definição. Três cópias da regra dariam três respostas diferentes para
// a mesma marca.

const DIAS_VALIDADE = 30;

export type Canal = "instagram" | "linkedin";

export type Falta = {
  chave: "conta" | "horario" | "token_expirado" | "token_invalido";
  texto: string;
};

export type DadosPublicacao = {
  slug: string;
  /** credencial do Instagram gravada no banco */
  igNoBanco: boolean;
  /** credencial do Instagram vinda de variável de ambiente (META_<SLUG>_*) */
  igNoAmbiente: boolean;
  /** credencial do LinkedIn gravada no banco */
  linkedinNoBanco: boolean;
  /** quando a credencial foi conferida pela última vez contra a rede */
  igValidadoEm: string | Date | null;
  /** a última conferência falhou */
  igInvalido: boolean;
  /** quantos horários de publicação a marca tem */
  horarios: number;
};

export type Publicavel = {
  ok: boolean;
  faltando: Falta[];
  canais: Canal[];
};

function diasDesde(quando: string | Date, agora: Date): number | null {
  const d = quando instanceof Date ? quando : new Date(quando);
  if (Number.isNaN(d.getTime())) return null;
  return (agora.getTime() - d.getTime()) / 86_400_000;
}

/**
 * Decide se a marca pode receber geração automática.
 *
 * Sobre a validade de 30 dias: a credencial que NUNCA foi conferida passa. É
 * deliberado. Exigir o carimbo bloquearia todas as marcas no dia em que a
 * conferência entrou, inclusive as que publicam sem problema. O que reprova é
 * a conferência que FALHOU, que é informação de verdade; a ausência de
 * conferência é ausência de informação, e não deve ser lida como culpa.
 *
 * Desde 16/12 quem carimba é a publicação (`credencial-ig.ts`): cada post que
 * sai conta como conferência, e a recusa da Meta marca a marca. Uma varredura
 * diária dedicada ainda vale, para a marca que passa semanas sem publicar e
 * cujo token vence em silêncio.
 */
export function avaliarMarca(d: DadosPublicacao, agora = new Date()): Publicavel {
  const faltando: Falta[] = [];
  const canais: Canal[] = [];

  const temIg = d.igNoBanco || d.igNoAmbiente;
  if (temIg && !d.igInvalido) canais.push("instagram");
  if (d.linkedinNoBanco) canais.push("linkedin");

  if (canais.length === 0) {
    if (temIg && d.igInvalido) {
      faltando.push({
        chave: "token_invalido",
        texto: "o token do Instagram foi recusado na última conferência: reconecte a conta",
      });
    } else {
      faltando.push({
        chave: "conta",
        texto: "nenhuma rede conectada: conecte o Instagram para esta marca",
      });
    }
  }

  // Token velho demais não é motivo para apagar o canal da lista, e sim para
  // reconectar: o post publicado com token expirado falha na hora de sair, que
  // é o pior momento para descobrir.
  if (canais.includes("instagram") && d.igValidadoEm) {
    const dias = diasDesde(d.igValidadoEm, agora);
    if (dias !== null && dias > DIAS_VALIDADE) {
      faltando.push({
        chave: "token_expirado",
        texto: `o token do Instagram não é conferido há ${Math.floor(dias)} dias: reconecte a conta`,
      });
    }
  }

  if (d.horarios <= 0) {
    faltando.push({
      chave: "horario",
      texto: "nenhum horário de publicação: o post nasceria sem hora de sair",
    });
  }

  return { ok: faltando.length === 0, faltando, canais };
}

/** uma linha para a tela e para o log, dizendo o que falta */
export function resumoDaFalta(p: Publicavel): string {
  if (p.ok) return "pronta para publicar";
  return p.faltando.map((f) => f.texto).join("; ");
}

/**
 * Texto para quem tentou gastar IA numa marca sem produção (ia-guarda.ts).
 * Null quando a marca está pronta e a IA pode rodar.
 */
export function mensagemDePausa(p: Publicavel): string | null {
  if (p.ok) return null;
  return `IA pausada para esta marca até concluir a produção: ${resumoDaFalta(p)}. Veja o passo a passo na ficha da marca.`;
}
