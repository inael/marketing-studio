import { describe, expect, it } from "vitest";
import { CICLO_PADRAO, cicloDeSettings, horaLocal, janelaDoDia, marcos, prazoNoCiclo } from "./ciclo";

// 06/12/2026 11:30 UTC = 08:30 em São Paulo (UTC-3, sem horário de verão)
const MEIO_CICLO = new Date("2026-12-06T11:30:00Z");

describe("janela do dia", () => {
  it("abre às 08:00 de São Paulo, que é 11:00 UTC", () => {
    const { inicio, fim } = janelaDoDia(CICLO_PADRAO, MEIO_CICLO);
    expect(inicio.toISOString()).toBe("2026-12-06T11:00:00.000Z");
    expect(fim.toISOString()).toBe("2026-12-06T12:00:00.000Z");
  });

  it("usa a data local do fuso, não a do servidor", () => {
    // 02:00 UTC de dia 7 ainda é dia 6 em São Paulo (23:00)
    const { inicio } = janelaDoDia(CICLO_PADRAO, new Date("2026-12-07T02:00:00Z"));
    expect(horaLocal(inicio, "America/Sao_Paulo")).toBe("08:00");
    expect(inicio.toISOString().slice(0, 10)).toBe("2026-12-06");
  });

  it("marca o ciclo como encerrado depois do fim", () => {
    expect(janelaDoDia(CICLO_PADRAO, new Date("2026-12-06T13:00:00Z")).encerrado).toBe(true);
    expect(janelaDoDia(CICLO_PADRAO, MEIO_CICLO).encerrado).toBe(false);
  });

  it("funciona num fuso diferente do padrão", () => {
    const lisboa = { ...CICLO_PADRAO, timezone: "Europe/Lisbon" };
    const { inicio } = janelaDoDia(lisboa, MEIO_CICLO);
    expect(horaLocal(inicio, "Europe/Lisbon")).toBe("08:00");
    expect(inicio.toISOString()).toBe("2026-12-06T08:00:00.000Z"); // Lisboa = UTC no inverno
  });
});

describe("marcos das etapas", () => {
  it("a última etapa termina exatamente no fim da janela", () => {
    const { janela, limite } = marcos(CICLO_PADRAO, MEIO_CICLO);
    expect(limite.pronta.getTime()).toBe(janela.fim.getTime());
  });

  it("encadeia as fatias na ordem do fluxo", () => {
    const { limite } = marcos(CICLO_PADRAO, MEIO_CICLO);
    const tz = "America/Sao_Paulo";
    expect(horaLocal(limite.entrada, tz)).toBe("08:05");
    expect(horaLocal(limite.redacao, tz)).toBe("08:20");
    expect(horaLocal(limite.aprovacao_copy, tz)).toBe("08:30");
    expect(horaLocal(limite.pronta, tz)).toBe("09:00");
  });

  it("reescala as fatias quando a duração muda, sem reconfigurar etapa a etapa", () => {
    const dobro = { ...CICLO_PADRAO, duracaoMin: 120 };
    const { janela, limite } = marcos(dobro, MEIO_CICLO);
    expect(limite.pronta.getTime()).toBe(janela.fim.getTime());
    // entrada valia 5 de 60; com 120 passa a valer 10
    expect(horaLocal(limite.entrada, "America/Sao_Paulo")).toBe("08:10");
  });
});

describe("estado do prazo", () => {
  const p = (etapa: Parameters<typeof prazoNoCiclo>[0], agora: string) =>
    prazoNoCiclo(etapa, CICLO_PADRAO, new Date(agora))!;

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
    expect(prazoNoCiclo("entrada", { ...CICLO_PADRAO, ativo: false }, MEIO_CICLO)).toBeNull();
  });
});

describe("leitura das configurações", () => {
  it("cai no padrão quando não há nada gravado", () => {
    expect(cicloDeSettings({})).toEqual(CICLO_PADRAO);
  });

  it("ignora hora inválida em vez de quebrar a tela", () => {
    expect(cicloDeSettings({ ciclo_inicio: "25:99" }).inicio).toBe("08:00");
    expect(cicloDeSettings({ ciclo_inicio: "06:30" }).inicio).toBe("06:30");
  });

  it("rejeita duração fora de limites plausíveis", () => {
    expect(cicloDeSettings({ ciclo_duracao_min: "0" }).duracaoMin).toBe(60);
    expect(cicloDeSettings({ ciclo_duracao_min: "90" }).duracaoMin).toBe(90);
  });

  it("aceita fatia por etapa", () => {
    expect(cicloDeSettings({ ciclo_min_design: "20" }).minutosPorEtapa.design).toBe(20);
  });
});
