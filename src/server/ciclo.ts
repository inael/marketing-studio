import { ETAPAS, type Etapa } from "./etapas";
import { etapaDoFormato, ETAPAS_DO_FORMATO, type Formato } from "./formatos";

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
  /** horários locais de abertura, em ordem: ["08:00", "14:00"] */
  horarios: string[];
  /** minutos do ciclo inteiro, da abertura ao "tudo publicado" */
  duracaoMin: number;
  timezone: string;
  /** quantos posts cada ciclo quer colocar no ar, por marca */
  postsPorCiclo: number;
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
  // o caminho de stories: roteiro é escrita, storyboard é geração de imagem
  // (uma por cena), e por isso leva mais tempo que uma arte só
  roteiro: 10,
  storyboard: 15,
  aprovacao_copy: 7,
  design: 12,
  revisao_arte: 3,
  aprovacao_arte: 7,
  pronta: 8,
};

export const CICLO_PADRAO: CicloConfig = {
  ativo: true,
  horarios: ["08:00"],
  duracaoMin: 60,
  timezone: "America/Sao_Paulo",
  postsPorCiclo: 3,
  minutosPorEtapa: MINUTOS_PADRAO,
};

const HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function horaValida(v: string): boolean {
  return HORA_RE.test(v);
}

/** "08:00, 14:00" ou "08:00
14:00" -> ["08:00","14:00"], sem repetidos e em ordem */
export function parseHorarios(bruto: string | undefined | null): string[] {
  const achados = (bruto ?? "")
    .split(/[\s,;]+/)
    .map((v) => v.trim())
    .filter((v) => horaValida(v));
  return [...new Set(achados)].sort();
}

/** lê o ciclo de app_settings, caindo no padrão a cada campo ausente ou inválido */
export function cicloDeSettings(s: Record<string, string>): CicloConfig {
  // aceita o campo antigo (ciclo_inicio, um horário só) para não perder a
  // configuração de quem já salvou antes dos múltiplos horários existirem
  const lista = parseHorarios(s.ciclo_horarios ?? s.ciclo_inicio);
  const horarios = lista.length ? lista : CICLO_PADRAO.horarios;
  const posts = Number(s.ciclo_posts_por_ciclo);
  const dur = Number(s.ciclo_duracao_min);
  const minutos = { ...MINUTOS_PADRAO };
  for (const e of ETAPAS) {
    const v = Number(s[`ciclo_min_${e}`]);
    if (Number.isFinite(v) && v >= 0) minutos[e] = v;
  }
  return {
    ativo: (s.ciclo_ativo ?? "on") !== "off",
    horarios,
    duracaoMin: Number.isFinite(dur) && dur >= 5 && dur <= 24 * 60 ? dur : CICLO_PADRAO.duracaoMin,
    timezone: s.ciclo_timezone || CICLO_PADRAO.timezone,
    postsPorCiclo: Number.isFinite(posts) && posts >= 1 && posts <= 20 ? Math.round(posts) : CICLO_PADRAO.postsPorCiclo,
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

export type OrigemCiclo = "agendado" | "manual";

export type Janela = {
  inicio: Date;
  fim: Date;
  origem: OrigemCiclo;
  /** o rótulo do horário agendado ("08:00"); vazio nos avulsos */
  rotulo: string;
  /** quantos posts este ciclo quer, se ele pedir algo diferente do padrão */
  postsAlvo?: number | null;
};

/** um ciclo avulso já gravado, como vem da tabela `ciclos` */
export type CicloManual = { inicio: Date; fim: Date; postsAlvo?: number | null };

/** todas as janelas agendadas do dia corrente, em ordem */
export function janelasDoDia(cfg: CicloConfig, agora = new Date()): Janela[] {
  return cfg.horarios.map((h) => {
    const inicio = instanteLocal(agora, h, cfg.timezone);
    return {
      inicio,
      fim: new Date(inicio.getTime() + cfg.duracaoMin * 60_000),
      origem: "agendado" as const,
      rotulo: h,
    };
  });
}

export type EstadoCiclo = "ativo" | "antes" | "encerrado";

export type Resolucao = {
  /** a janela que manda agora: a ativa, ou a próxima, ou a última do dia */
  janela: Janela;
  estado: EstadoCiclo;
  /** a próxima janela depois da atual, quando houver mais alguma hoje */
  proxima: Janela | null;
};

/**
 * Qual ciclo vale neste instante.
 *
 * A regra de desempate é simples e é a que menos surpreende: um ciclo avulso
 * que esteja correndo ganha de um agendado, porque alguém apertou o botão de
 * propósito, agora. Fora disso vale a janela agendada que contém o instante;
 * se nenhuma contém, aponta para a próxima do dia; se o dia acabou, devolve a
 * última como encerrada.
 */
export function resolverCiclo(cfg: CicloConfig, manuais: CicloManual[], agora = new Date()): Resolucao | null {
  const agendadas = janelasDoDia(cfg, agora).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const avulsas: Janela[] = manuais.map((m) => ({
    inicio: m.inicio,
    fim: m.fim,
    origem: "manual" as const,
    rotulo: "",
    postsAlvo: m.postsAlvo ?? null,
  }));

  const t = agora.getTime();
  const contem = (j: Janela) => t >= j.inicio.getTime() && t <= j.fim.getTime();

  // avulso correndo tem prioridade; entre vários, o que começou por último
  const avulsoAtivo = avulsas.filter(contem).sort((a, b) => b.inicio.getTime() - a.inicio.getTime())[0];
  if (avulsoAtivo) {
    const depois = agendadas.find((j) => j.inicio.getTime() > t) ?? null;
    return { janela: avulsoAtivo, estado: "ativo", proxima: depois };
  }

  const ativa = agendadas.find(contem);
  if (ativa) {
    const depois = agendadas.find((j) => j.inicio.getTime() > ativa.fim.getTime()) ?? null;
    return { janela: ativa, estado: "ativo", proxima: depois };
  }

  const futura = agendadas.find((j) => j.inicio.getTime() > t);
  if (futura) {
    const depois = agendadas.find((j) => j.inicio.getTime() > futura.inicio.getTime()) ?? null;
    return { janela: futura, estado: "antes", proxima: depois };
  }

  const ultima = agendadas[agendadas.length - 1];
  if (!ultima) return null; // sem horário nenhum configurado
  return { janela: ultima, estado: "encerrado", proxima: null };
}

/**
 * O horário limite de cada etapa dentro de uma janela, acumulando as fatias.
 *
 * As fatias são reescaladas para caber na duração: assim dá para mudar o ciclo
 * de 60 para 90 minutos sem reconfigurar as nove etapas uma a uma.
 */
/**
 * Reparte a janela entre as etapas DO CAMINHO daquele formato.
 *
 * O formato importa aqui, e não é detalhe: Feed e Stories têm etapas
 * diferentes no meio. Repartindo a hora entre todas as etapas que existem, um
 * card de feed perderia tempo para Roteiro e Storyboard, que ele nunca visita
 * — a Entrada caiu de 5 para 3 minutos no dia em que as duas etapas novas
 * foram cadastradas, sem que nada no fluxo do feed tivesse mudado.
 *
 * Cada caminho é reescalado para caber na mesma janela. Os dois fecham no
 * horário do ciclo; o que muda é como os minutos se dividem lá dentro.
 */
export function marcosDaJanela(
  cfg: CicloConfig,
  janela: Janela,
  formato: Formato = "feed"
): Record<Etapa, Date> {
  const caminho = ETAPAS_DO_FORMATO[formato];
  const soma = caminho.reduce((n, e) => n + (cfg.minutosPorEtapa[e] ?? 0), 0);
  const total = janela.fim.getTime() - janela.inicio.getTime();
  const escala = soma > 0 ? total / (soma * 60_000) : 1;

  // Etapa fora deste caminho fecha junto com o ciclo. Ela não tem fatia
  // própria porque o card deste formato não passa por ela; devolver o
  // fechamento, em vez de deixar o campo vazio, evita espalhar verificação de
  // undefined por toda tela que só quer saber "a que horas isto fecha".
  const limite = Object.fromEntries(ETAPAS.map((e) => [e, janela.fim])) as Record<Etapa, Date>;
  let acc = 0;
  for (const e of caminho) {
    acc += (cfg.minutosPorEtapa[e] ?? 0) * 60_000 * escala;
    limite[e] = new Date(janela.inicio.getTime() + acc);
  }
  return limite;
}

export type EstadoPrazo = "no_prazo" | "atencao" | "estourado";

export type PrazoCiclo = {
  /** horário em que esta etapa tem de estar concluída, neste ciclo */
  limiteISO: string;
  /** fechamento do ciclo: quando tudo tem de estar publicado */
  fimISO: string;
  estado: EstadoPrazo;
  /** fatia desta etapa em minutos, para a tela explicar o número */
  fatiaMin: number;
};

/**
 * Onde esta etapa está em relação ao relógio do ciclo que está valendo.
 *
 * `atencao` entra no último quarto da fatia da etapa. Antes da abertura tudo
 * está no prazo: ninguém está atrasado antes de o ciclo começar.
 */
export function prazoNaJanela(
  etapa: Etapa,
  cfg: CicloConfig,
  janela: Janela,
  agora = new Date(),
  formato: Formato = "feed"
): PrazoCiclo | null {
  if (!cfg.ativo) return null;
  // etapa fora do caminho deste formato não tem prazo neste ciclo: um card de
  // feed não está atrasado no Storyboard, ele simplesmente não passa por lá
  if (!etapaDoFormato(etapa, formato)) return null;
  const fim = marcosDaJanela(cfg, janela, formato)[etapa];

  const soma = ETAPAS_DO_FORMATO[formato].reduce((n, e) => n + (cfg.minutosPorEtapa[e] ?? 0), 0);
  const total = janela.fim.getTime() - janela.inicio.getTime();
  const escala = soma > 0 ? total / (soma * 60_000) : 1;
  const fatiaMs = (cfg.minutosPorEtapa[etapa] ?? 0) * 60_000 * escala;

  const restante = fim.getTime() - agora.getTime();
  const estado: EstadoPrazo =
    agora < janela.inicio
      ? "no_prazo"
      : restante <= 0
        ? "estourado"
        : restante <= fatiaMs * 0.25
          ? "atencao"
          : "no_prazo";

  return { limiteISO: fim.toISOString(), fimISO: janela.fim.toISOString(), estado, fatiaMin: fatiaMs / 60_000 };
}

/**
 * Prazo DO CARD: conta a partir do momento em que ele entrou na etapa.
 *
 * É outro modelo de tempo, não um ajuste do anterior. `prazoNaJanela` fatia o
 * ciclo em horários fixos: a Redação fecha às 08:20 para todo mundo, e um card
 * que chegou às 08:19 já nasce atrasado. Aqui cada card tem o mesmo tanto de
 * minutos a partir da sua própria chegada, que é como a operação pensa o
 * trabalho ("esse post tem 10 minutos na redação") e é o que permite decidir
 * sozinho quando o tempo dele acabar, e não quando o relógio do dia bater.
 *
 * Sem `etapaDesde` (post que nunca se moveu) não há de quando contar: devolve
 * null em vez de inventar um começo.
 */
export function prazoDoCard(
  etapa: Etapa,
  etapaDesde: Date | string | null | undefined,
  cfg: CicloConfig,
  agora = new Date()
): PrazoCiclo | null {
  if (!cfg.ativo || !etapaDesde) return null;
  const minutos = cfg.minutosPorEtapa[etapa] ?? 0;
  if (minutos <= 0) return null;

  const inicio = new Date(etapaDesde);
  if (Number.isNaN(inicio.getTime())) return null;
  const fim = new Date(inicio.getTime() + minutos * 60_000);

  const restante = fim.getTime() - agora.getTime();
  const estado: EstadoPrazo =
    restante <= 0 ? "estourado" : restante <= minutos * 60_000 * 0.25 ? "atencao" : "no_prazo";

  return { limiteISO: fim.toISOString(), fimISO: fim.toISOString(), estado, fatiaMin: minutos };
}

/** "08:42" no fuso do ciclo, para rótulo de tela */
export function horaLocal(d: Date | string, timezone: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false })
    .format(typeof d === "string" ? new Date(d) : d);
}
