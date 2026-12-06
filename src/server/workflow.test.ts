import { describe, expect, it, vi } from "vitest";
import { acoesDaEtapa, colunaDe, quemFaz } from "./workflow";

// só as regras puras são testadas aqui: dependências de banco e Logto ficam fora
vi.mock("./db", () => ({ sql: vi.fn() }));
vi.mock("./posts", () => ({ getPost: vi.fn() }));
vi.mock("./permissoes", () => ({ auditar: vi.fn(), usuarioAtual: vi.fn() }));
vi.mock("./post-estado", () => ({ transicionar: vi.fn() }));

describe("workflow: ações por etapa", () => {
  it("a entrada só avança: não existe etapa anterior para devolver", () => {
    expect(acoesDaEtapa("entrada")).toEqual(["avancar"]);
  });

  it("nas demais etapas de produção também dá pra reprovar", () => {
    // mudou de propósito: quem recebe trabalho torto precisa poder devolver
    // com a orientação, e não só o supervisor nas etapas de aprovação
    expect(acoesDaEtapa("adaptacao")).toEqual(["avancar", "devolver"]);
    expect(acoesDaEtapa("redacao")).toEqual(["avancar", "devolver"]);
    expect(acoesDaEtapa("design")).toEqual(["avancar", "devolver"]);
  });

  it("revisão de marca avança ou devolve", () => {
    expect(acoesDaEtapa("revisao_copy")).toEqual(["avancar", "devolver"]);
    expect(acoesDaEtapa("revisao_arte")).toEqual(["avancar", "devolver"]);
  });

  it("aprovação do supervisor aprova ou devolve; pronta não tem ação", () => {
    expect(acoesDaEtapa("aprovacao_copy")).toEqual(["aprovar", "devolver"]);
    expect(acoesDaEtapa("aprovacao_arte")).toEqual(["aprovar", "devolver"]);
    expect(acoesDaEtapa("pronta")).toEqual([]);
  });
});

describe("workflow: quadro", () => {
  it("revisão e aprovação caem nas colunas certas", () => {
    expect(colunaDe("draft", "revisao_copy")).toBe("revisao");
    expect(colunaDe("draft", "revisao_arte")).toBe("revisao");
    expect(colunaDe("draft", "aprovacao_copy")).toBe("aprovacao");
    expect(colunaDe("draft", "aprovacao_arte")).toBe("aprovacao");
  });

  it("status de publicação manda sobre a etapa", () => {
    expect(colunaDe("approved", "pronta")).toBe("pronta");
    expect(colunaDe("scheduled", "pronta")).toBe("agendado");
    expect(colunaDe("published", "entrada")).toBe("publicado");
    expect(colunaDe("failed", "entrada")).toBe("falhou");
    expect(colunaDe("draft", null)).toBe("entrada");
  });
});

describe("workflow: responsável por etapa", () => {
  it("aprovação de copy vai para o supervisor da trilha", () => {
    expect(quemFaz("aprovacao_copy", "organico")).toBe("Supervisor de conteúdo");
    expect(quemFaz("aprovacao_copy", "pago")).toBe("Supervisor de mídia paga");
  });

  it("redação e design mudam de agente por trilha", () => {
    expect(quemFaz("redacao", "organico")).toContain("Estrategista");
    expect(quemFaz("redacao", "pago")).toContain("Redator de anúncios");
    expect(quemFaz("design", "pago")).toContain("Diretor de arte");
  });
});
