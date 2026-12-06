import { describe, expect, it } from "vitest";
import {
  CICLO_PADRAO,
  cicloDeSettings,
  horaLocal,
  janelasDoDia,
  marcosDaJanela,
  parseHorarios,
  prazoDoCard,
  prazoNaJanela,
  resolverCiclo,
  type CicloConfig,
} from "./ciclo";

const TZ = "America/Sao_Paulo";
// 06/12/2026 11:30 UTC = 08:30 em São Paulo (UTC-3, sem horário de verão)
const EM = (iso: string) => new Date(iso);
const MEIO = EM("2026-12-06T11:30:00Z");

const DOIS_TURNOS: CicloConfig = { ...CICLO_PADRAO, horarios: ["08:00", "14:00"] };

describe("horários", () => {
  it("aceita vírgula, espaço e quebra de linha, sem repetir e em ordem", () => {
    expect(parseHorarios("14:00, 08:00")).toEqual(["08:00", "14:00"]);
    expect(parseHorarios("08:00\n08:00 19:30")).toEqual(["08:00", "19:30"]);
  });

  it("descarta hora inválida em vez de aceitar lixo", () => {
    expect(parseHorarios("08:00, 25:99, abc")).toEqual(["08:00"]);
    expect(parseHorarios("")).toEqual([]);
  });

  it("aproveita o campo antigo de horário único de quem já tinha salvo", () => {
    expect(cicloDeSettings({ ciclo_inicio: "06:30" }).horarios).toEqual(["06:30"]);
    // o campo novo manda quando os dois existem
    expect(cicloDeSettings({ ciclo_inicio: "06:30", ciclo_horarios: "09:00,15:00" }).horarios).toEqual([
      "09:00",
      "15:00",
    ]);
  });

  it("limita a meta de posts ao razoável", () => {
    expect(cicloDeSettings({ ciclo_posts_por_ciclo: "2" }).postsPorCiclo).toBe(2);
    expect(cicloDeSettings({ ciclo_posts_por_ciclo: "0" }).postsPorCiclo).toBe(3);
    expect(cicloDeSettings({ ciclo_posts_por_ciclo: "999" }).postsPorCiclo).toBe(3);
  });
});

describe("janelas do dia", () => {
  it("abre cada horário no fuso certo", () => {
    const js = janelasDoDia(DOIS_TURNOS, MEIO);
    expect(js.map((j) => horaLocal(j.inicio, TZ))).toEqual(["08:00", "14:00"]);
    expect(js[0].inicio.toISOString()).toBe("2026-12-06T11:00:00.000Z");
  });

  it("usa a data local do fuso, não a do servidor", () => {
    // 02:00 UTC de dia 7 ainda é dia 6 em São Paulo (23:00)
    const [j] = janelasDoDia(CICLO_PADRAO, EM("2026-12-07T02:00:00Z"));
    expect(j.inicio.toISOString().slice(0, 10)).toBe("2026-12-06");
  });
});

describe("qual ciclo vale agora", () => {
  const r = (agora: string, cfg = DOIS_TURNOS, manuais: { inicio: Date; fim: Date }[] = []) =>
    resolverCiclo(cfg, manuais, EM(agora))!;

  it("às 08:30 vale o turno das 08:00, e aponta o das 14:00 como próximo", () => {
    const x = r("2026-12-06T11:30:00Z");
    expect(x.estado).toBe("ativo");
    expect(x.janela.rotulo).toBe("08:00");
    expect(x.proxima?.rotulo).toBe("14:00");
  });

  it("às 10:00, entre os dois turnos, aponta o das 14:00 como o próximo a abrir", () => {
    const x = r("2026-12-06T13:00:00Z");
    expect(x.estado).toBe("antes");
    expect(x.janela.rotulo).toBe("14:00");
  });

  it("depois do último turno o dia está encerrado", () => {
    expect(r("2026-12-06T20:00:00Z").estado).toBe("encerrado");
  });

  it("um ciclo avulso correndo ganha do agendado", () => {
    const manual = { inicio: EM("2026-12-06T11:20:00Z"), fim: EM("2026-12-06T12:20:00Z") };
    const x = r("2026-12-06T11:30:00Z", DOIS_TURNOS, [manual]);
    expect(x.janela.origem).toBe("manual");
    expect(x.estado).toBe("ativo");
  });

  it("avulso já encerrado não atrapalha o agendado que está correndo", () => {
    const velho = { inicio: EM("2026-12-06T06:00:00Z"), fim: EM("2026-12-06T07:00:00Z") };
    const x = r("2026-12-06T11:30:00Z", DOIS_TURNOS, [velho]);
    expect(x.janela.origem).toBe("agendado");
    expect(x.janela.rotulo).toBe("08:00");
  });

  it("entre dois avulsos sobrepostos vale o que começou por último", () => {
    const a = { inicio: EM("2026-12-06T11:00:00Z"), fim: EM("2026-12-06T12:00:00Z") };
    const b = { inicio: EM("2026-12-06T11:25:00Z"), fim: EM("2026-12-06T12:25:00Z") };
    const x = r("2026-12-06T11:30:00Z", DOIS_TURNOS, [a, b]);
    expect(x.janela.inicio.toISOString()).toBe(b.inicio.toISOString());
  });

  it("um avulso vale mesmo fora de qualquer horário agendado", () => {
    const madrugada = { inicio: EM("2026-12-06T04:00:00Z"), fim: EM("2026-12-06T05:00:00Z") };
    const x = r("2026-12-06T04:30:00Z", DOIS_TURNOS, [madrugada]);
    expect(x.estado).toBe("ativo");
    expect(x.janela.origem).toBe("manual");
  });

  it("devolve null quando não há horário nenhum e nenhum avulso", () => {
    expect(resolverCiclo({ ...CICLO_PADRAO, horarios: [] }, [], MEIO)).toBeNull();
  });
});

describe("marcos das etapas", () => {
  it("a última etapa termina exatamente no fim da janela", () => {
    const [j] = janelasDoDia(CICLO_PADRAO, MEIO);
    expect(marcosDaJanela(CICLO_PADRAO, j).pronta.getTime()).toBe(j.fim.getTime());
  });

  it("encadeia as fatias na ordem do fluxo", () => {
    const [j] = janelasDoDia(CICLO_PADRAO, MEIO);
    const m = marcosDaJanela(CICLO_PADRAO, j);
    expect(horaLocal(m.entrada, TZ)).toBe("08:05");
    expect(horaLocal(m.redacao, TZ)).toBe("08:20");
    expect(horaLocal(m.pronta, TZ)).toBe("09:00");
  });

  it("vale para o turno da tarde também", () => {
    const j = janelasDoDia(DOIS_TURNOS, MEIO)[1];
    expect(horaLocal(marcosDaJanela(DOIS_TURNOS, j).pronta, TZ)).toBe("15:00");
  });

  it("reescala as fatias quando a duração muda", () => {
    const dobro = { ...CICLO_PADRAO, duracaoMin: 120 };
    const [j] = janelasDoDia(dobro, MEIO);
    expect(horaLocal(marcosDaJanela(dobro, j).entrada, TZ)).toBe("08:10");
  });

  it("um ciclo avulso de 30 min comprime as mesmas nove etapas", () => {
    const avulso = {
      inicio: EM("2026-12-06T11:00:00Z"),
      fim: EM("2026-12-06T11:30:00Z"),
      origem: "manual" as const,
      rotulo: "",
    };
    const m = marcosDaJanela(CICLO_PADRAO, avulso);
    expect(m.pronta.getTime()).toBe(avulso.fim.getTime());
    expect(horaLocal(m.entrada, TZ)).toBe("08:02"); // 5 de 60 vira 2,5 de 30
  });
});

describe("estado do prazo", () => {
  const p = (etapa: Parameters<typeof prazoNaJanela>[0], agora: string) => {
    const [j] = janelasDoDia(CICLO_PADRAO, EM(agora));
    return prazoNaJanela(etapa, CICLO_PADRAO, j, EM(agora))!;
  };

  it("às 08:30 a entrada (limite 08:05) está estourada", () => {
    expect(p("entrada", "2026-12-06T11:30:00Z").estado).toBe("estourado");
  });

  it("às 08:30 a etapa pronta (limite 09:00) está no prazo", () => {
    expect(p("pronta", "2026-12-06T11:30:00Z").estado).toBe("no_prazo");
  });

  it("ninguém está atrasado antes da abertura", () => {
    expect(p("entrada", "2026-12-06T09:00:00Z").estado).toBe("no_prazo");
  });

  it("entra em atenção no último quarto da fatia", () => {
    // design: limite 08:42, fatia 12 min -> atenção a partir de 08:39
    expect(p("design", "2026-12-06T11:38:00Z").estado).toBe("no_prazo");
    expect(p("design", "2026-12-06T11:40:00Z").estado).toBe("atencao");
  });

  it("devolve null com o ciclo desligado", () => {
    const [j] = janelasDoDia(CICLO_PADRAO, MEIO);
    expect(prazoNaJanela("entrada", { ...CICLO_PADRAO, ativo: false }, j, MEIO)).toBeNull();
  });
});

describe("prazo do card", () => {
  const CHEGOU = EM("2026-12-06T11:30:00Z"); // 08:30 em São Paulo

  it("conta a partir da chegada do card, não do relógio do dia", () => {
    // redação tem 10 min no padrão: chegou 08:30, vence 08:40
    const p = prazoDoCard("redacao", CHEGOU, CICLO_PADRAO, EM("2026-12-06T11:35:00Z"))!;
    expect(horaLocal(p.limiteISO, TZ)).toBe("08:40");
    expect(p.estado).toBe("no_prazo");
  });

  it("entra em atenção no último quarto e estoura no fim", () => {
    expect(prazoDoCard("redacao", CHEGOU, CICLO_PADRAO, EM("2026-12-06T11:38:00Z"))!.estado).toBe("atencao");
    expect(prazoDoCard("redacao", CHEGOU, CICLO_PADRAO, EM("2026-12-06T11:41:00Z"))!.estado).toBe("estourado");
  });

  it("dois cards na mesma etapa têm prazos diferentes, cada um do seu começo", () => {
    const cedo = prazoDoCard("design", EM("2026-12-06T11:00:00Z"), CICLO_PADRAO, MEIO)!;
    const tarde = prazoDoCard("design", EM("2026-12-06T11:29:00Z"), CICLO_PADRAO, MEIO)!;
    expect(cedo.limiteISO).not.toBe(tarde.limiteISO);
    expect(cedo.estado).toBe("estourado");
    expect(tarde.estado).toBe("no_prazo");
  });

  it("sem data de chegada não inventa começo", () => {
    expect(prazoDoCard("redacao", null, CICLO_PADRAO, MEIO)).toBeNull();
  });

  it("devolve null com o ciclo desligado", () => {
    expect(prazoDoCard("redacao", CHEGOU, { ...CICLO_PADRAO, ativo: false }, MEIO)).toBeNull();
  });
});
