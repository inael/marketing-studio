import { describe, it, expect } from "vitest";
import { checarEtapa, etapasAnteriores, type DadosDoCard } from "./checklist";

const VAZIO: DadosDoCard = {
  assunto: null,
  justificativa: null,
  fonte: null,
  legenda: "",
  temArte: false,
  aprovadoPor: null,
  agendadoPara: null,
};

describe("checarEtapa", () => {
  it("entrada sem assunto nem fonte não tem nada feito", () => {
    const c = checarEtapa("entrada", VAZIO);
    expect(c.total).toBe(2);
    expect(c.feitos).toBe(0);
    expect(c.pct).toBe(0);
  });

  it("entrada com assunto fica na metade", () => {
    const c = checarEtapa("entrada", { ...VAZIO, assunto: "Farmácias nos supermercados" });
    expect(c.feitos).toBe(1);
    expect(c.pct).toBe(50);
  });

  it("espaço em branco não conta como assunto escrito", () => {
    const c = checarEtapa("entrada", { ...VAZIO, assunto: "   \n  " });
    expect(c.feitos).toBe(0);
  });

  it("legenda curta demais não fecha a redação", () => {
    const c = checarEtapa("redacao", { ...VAZIO, legenda: "Compre já" });
    expect(c.pct).toBe(0);
    expect(c.itens[0].comoFazer).toBeTruthy();
  });

  it("legenda com corpo fecha a redação", () => {
    const legenda = "A adoção de agentes de IA cresceu no Brasil e isso muda como as equipes vendem.";
    const c = checarEtapa("redacao", { ...VAZIO, legenda });
    expect(c.pct).toBe(100);
    expect(c.itens[0].feito).toBe(true);
  });

  it("design depende da arte existir de verdade", () => {
    expect(checarEtapa("design", VAZIO).pct).toBe(0);
    expect(checarEtapa("design", { ...VAZIO, temArte: true }).pct).toBe(100);
  });

  it("revisão não inventa item sem lastro no banco", () => {
    const c = checarEtapa("revisao_copy", VAZIO);
    expect(c.itens).toEqual([]);
    expect(c.total).toBe(0);
    // sem item a cobrar, a etapa não pode aparecer como 0% e parecer travada
    expect(c.pct).toBe(100);
  });

  it("aprovação só fecha quando alguém decidiu", () => {
    expect(checarEtapa("aprovacao_copy", VAZIO).pct).toBe(0);
    expect(checarEtapa("aprovacao_copy", { ...VAZIO, aprovadoPor: "Inael" }).pct).toBe(100);
  });

  it("pronta cobra o horário de publicação", () => {
    expect(checarEtapa("pronta", VAZIO).pct).toBe(0);
    expect(checarEtapa("pronta", { ...VAZIO, agendadoPara: "2026-12-09T11:00:00Z" }).pct).toBe(100);
  });
});

describe("etapasAnteriores", () => {
  it("a primeira etapa não tem nada para trás", () => {
    expect(etapasAnteriores("entrada")).toEqual([]);
  });

  it("devolve as etapas na ordem do fluxo", () => {
    expect(etapasAnteriores("redacao")).toEqual(["entrada", "adaptacao"]);
  });

  it("a última etapa tem todas as outras atrás dela", () => {
    expect(etapasAnteriores("pronta")).toHaveLength(8);
  });
});
