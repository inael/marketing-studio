import { ETAPAS, type Etapa } from "./etapas";

/**
 * Ciclo diário de publicação.
 *
 * A operação não tem prazos soltos por etapa: tem uma JANELA fechada. Começa às
 * 08:00, e às 09:00 o dia está publicado. Cada etapa recebe uma fatia dessa
 * hora, e o prazo de cada uma é um horário absoluto do dia — 08:20, 08:42 — não
 * "12 horas a partir de quando chegou".
 *
 * A diferença importa: num prazo relativo, uma demanda que entra às 08:50 ainda
 * teria 12h pela frente e o dia fecharia sem ela. Aqui o relógio é o mesmo para
 * todo mundo, e é o relógio do fechamento.
 */

export type CicloConfig = {
  ativo: boolean;
  /** "08:00" — hora local de abertura */
  inicio: string;
  /** minutos do ciclo inteiro, da abertura ao "tudo publicado" */
  duracaoMin: number;
  timezone: string;
  /** fatia nominal de cada etapa, em minutos; reescalada se não somar a duração */
  minutosPorEtapa: Record<Etapa, number>;
};

// Padrão: 1 hora, das 08:00 às 09:00. As etapas de agente são curtas porque são
// automáticas; as duas de aprovação ficam com 7 min cada porque dependem de
// alguém abrir a tela e decidir — é o único ponto do ciclo que espera gente.
export const MINUTOS_PADRAO: Record<Etapa, number> = {
  entrada: 5,
  adaptacao: 5,
  redacao: 10,
  revisao_copy: 3,
  aprovacao_copy: 7,
  design: 12,
  revisao_arte: 3,
  aprovacao_arte: 7,
  pronta: 8,
};

export const CICLO_PADRAO: CicloConfig = {
  ativo: true,
  inicio: "08:00",
  duracaoMin: 60,
  timezone: "America/Sao_Paulo",
  minutosPorEtapa: MINUTOS_PADRAO,
};

const HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function horaValida(v: string): boolean {
  return HORA_RE.test(v);
}

/** lê o ciclo de app_settings, caindo no padrão a cada campo ausente ou inválido */
export function cicloDeSettings(s: Record<string, string>): CicloConfig {
  const inicio = horaValida(s.ciclo_inicio ?? "") ? s.ciclo_inicio : CICLO_PADRAO.inicio;
  const dur = Number(s.ciclo_duracao_min);
  const minutos = { ...MINUTOS_PADRAO };
  for (const e of ETAPAS) {
    const v = Number(s[`ciclo_min_${e}`]);
    if (Number.isFinite(v) && v >= 0) minutos[e] = v;
  }
  return {
    ativo: (s.ciclo_ativo ?? "on") !== "off",
    inicio,
    duracaoMin: Number.isFinite(dur) && dur >= 5 && dur <= 24 * 60 ? dur : CICLO_PADRAO.duracaoMin,
    timezone: s.ciclo_timezone || CICLO_PADRAO.timezone,
    minutosPorEtapa: minutos,
  };
}

/**
 * O instante UTC de uma hora local num fuso, para a data que `ref` representa ali.
 *
 * Node não tem conversão de fuso embutida, só formatação. O truque: formatar o
 * palpite no fuso alvo, medir o quanto ele deslocou, e descontar. Uma passada
 * basta no Brasil, que não tem horário de verão desde 2019.
 */
function instanteLocal(ref: Date, hhmm: string, timezone: string): Date {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const partes = (d: Date) => {
    const o: Record<string, number> = {};
    for (const p of fmt.formatToParts(d)) if (p.type !== "literal") o[p.type] = Number(p.value);
    // 24 aparece em vez de 0 em algumas plataformas
    if (o.hour === 24) o.hour = 0;
    return o;
  };

  const hoje = partes(ref);
  const [hh, mm] = hhmm.split(":").map(Number);
  const palpite = Date.UTC(hoje.year, hoje.month - 1, hoje.day, hh, mm, 0);
  const noFuso = partes(new Date(palpite));
  const comoUtc = Date.UTC(noFuso.year, noFuso.month - 1, noFuso.day, noFuso.hour, noFuso.minute, noFuso.second);
  return new Date(palpite - (comoUtc - palpite));
}

export type Janela = { inicio: Date; fim: Date; /** o ciclo de hoje já fechou */ encerrado: boolean };

/** a janela do dia corrente no fuso do ciclo */
export function janelaDoDia(cfg: CicloConfig, agora = new Date()): Janela {
  const inicio = instanteLocal(agora, cfg.inicio, cfg.timezone);
  const fim = new Date(inicio.getTime() + cfg.duracaoMin * 60_000);
  return { inicio, fim, encerrado: agora.getTime() > fim.getTime() };
}

/**
 * O horário limite de cada etapa dentro da janela, acumulando as fatias.
 *
 * As fatias são reescaladas para caber na duração: assim dá para mudar o ciclo
 * de 60 para 90 minutos sem reconfigurar as nove etapas uma a uma.
 */
export function marcos(cfg: CicloConfig, agora = new Date()): { janela: Janela; limite: Record<Etapa, Date> } {
  const janela = janelaDoDia(cfg, agora);
  const soma = ETAPAS.reduce((n, e) => n + (cfg.minutosPorEtapa[e] ?? 0), 0);
  const escala = soma > 0 ? cfg.duracaoMin / soma : 1;

  const limite = {} as Record<Etapa, Date>;
  let acc = 0;
  for (const e of ETAPAS) {
    acc += (cfg.minutosPorEtapa[e] ?? 0) * escala;
    limite[e] = new Date(janela.inicio.getTime() + acc * 60_000);
  }
  return { janela, limite };
}

export type EstadoPrazo = "no_prazo" | "atencao" | "estourado";

export type PrazoCiclo = {
  /** horário em que esta etapa tem de estar concluída, hoje */
  limiteISO: string;
  /** fechamento do ciclo: quando tudo tem de estar publicado */
  fimISO: string;
  estado: EstadoPrazo;
  /** fatia desta etapa em minutos, para a tela explicar o número */
  fatiaMin: number;
};

/**
 * Onde esta etapa está em relação ao relógio do dia.
 *
 * `atencao` entra no último quarto da fatia da etapa. Antes da abertura tudo
 * está no prazo: ninguém está atrasado às 7h da manhã.
 */
export function prazoNoCiclo(etapa: Etapa, cfg: CicloConfig, agora = new Date()): PrazoCiclo | null {
  if (!cfg.ativo) return null;
  const { janela, limite } = marcos(cfg, agora);
  const fim = limite[etapa];
  if (!fim) return null;

  const soma = ETAPAS.reduce((n, e) => n + (cfg.minutosPorEtapa[e] ?? 0), 0);
  const escala = soma > 0 ? cfg.duracaoMin / soma : 1;
  const fatiaMin = (cfg.minutosPorEtapa[etapa] ?? 0) * escala;

  const restante = fim.getTime() - agora.getTime();
  const estado: EstadoPrazo =
    agora < janela.inicio
      ? "no_prazo"
      : restante <= 0
        ? "estourado"
        : restante <= fatiaMin * 60_000 * 0.25
          ? "atencao"
          : "no_prazo";

  return { limiteISO: fim.toISOString(), fimISO: janela.fim.toISOString(), estado, fatiaMin };
}

/** "08:42" no fuso do ciclo, para rótulo de tela */
export function horaLocal(d: Date | string, timezone: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false })
    .format(typeof d === "string" ? new Date(d) : d);
}
