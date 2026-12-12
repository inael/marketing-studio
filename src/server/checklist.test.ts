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
  cenas: null,
};

/** card de stories: as cenas existem, e é por elas que ele é cobrado */
const COM_CENAS = (p: Partial<NonNullable<DadosDoCard["cenas"]>>): DadosDoCard => ({
  ...VAZIO,
  cenas: { total: 0, comNarracao: 0, comFrame: 0, comVideo: 0, aceitas: 0, ...p },
});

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

// O caminho de stories: o Design da mesma etapa cobra coisas diferentes, e é
// isso que impede um reel de passar com uma imagem só e nenhum vídeo.
describe("checarEtapa no caminho de stories", () => {
  it("roteiro exige pelo menos duas cenas, todas com narração", () => {
    expect(checarEtapa("roteiro", COM_CENAS({ total: 1, comNarracao: 1 }), "stories").pct).toBe(50);
    expect(checarEtapa("roteiro", COM_CENAS({ total: 3, comNarracao: 3 }), "stories").pct).toBe(100);
    expect(checarEtapa("roteiro", COM_CENAS({ total: 3, comNarracao: 2 }), "stories").pct).toBe(50);
  });

  it("storyboard exige quadro em toda cena e todos conferidos", () => {
    expect(checarEtapa("storyboard", COM_CENAS({ total: 3, comFrame: 3, aceitas: 0 }), "stories").pct).toBe(50);
    expect(checarEtapa("storyboard", COM_CENAS({ total: 3, comFrame: 3, aceitas: 3 }), "stories").pct).toBe(100);
  });

  it("no feed o Design cobra a arte; nos stories cobra o vídeo de cada cena", () => {
    expect(checarEtapa("design", { ...VAZIO, temArte: true }).itens[0].chave).toBe("arte");
    const s = checarEtapa("design", COM_CENAS({ total: 2, comVideo: 1 }), "stories");
    expect(s.itens[0].chave).toBe("videos");
    expect(s.pct).toBe(0);
    expect(checarEtapa("design", COM_CENAS({ total: 2, comVideo: 2 }), "stories").pct).toBe(100);
  });

  it("o rótulo da etapa muda de língua no caminho de stories", () => {
    expect(checarEtapa("design", VAZIO).label).toBe("Design");
    expect(checarEtapa("design", COM_CENAS({}), "stories").label).toBe("Geração das cenas");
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

  // A regra que evita alarme falso: um carrossel nunca passou por Roteiro, e um
  // reel nunca passou por Redação. Com a lista geral, a linha do tempo de um
  // mostrava as etapas do outro como "seguiu sem cumprir".
  it("cada formato só olha para trás no caminho dele", () => {
    expect(etapasAnteriores("aprovacao_copy", "feed")).toEqual([
      "entrada",
      "adaptacao",
      "redacao",
      "revisao_copy",
    ]);
    expect(etapasAnteriores("aprovacao_copy", "stories")).toEqual([
      "entrada",
      "adaptacao",
      "roteiro",
      "storyboard",
    ]);
  });
});
