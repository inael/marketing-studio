import { describe, expect, it } from "vitest";
import {
  anterioresNoFormato,
  etapaDoFormato,
  ETAPAS_DO_FORMATO,
  formatoDoTipo,
  formatoExclusivoDaEtapa,
  FORMATOS,
  primeiraEtapa,
  ROTULO_FORMATO,
  rotuloNoFormato,
} from "./formatos";
import { ETAPAS } from "./etapas";

describe("formatoDoTipo", () => {
  it("imagem e carrossel são feed; reel e story são vertical", () => {
    expect(formatoDoTipo("image")).toBe("feed");
    expect(formatoDoTipo("carousel")).toBe("feed");
    expect(formatoDoTipo("reel")).toBe("stories");
    expect(formatoDoTipo("story")).toBe("stories");
  });

  // O tipo vem do banco e pode estar nulo num rascunho antigo. Cair no feed é a
  // escolha certa: é o caminho que não cobra roteiro nem storyboard, então um
  // card sem tipo não fica preso pedindo cenas que ninguém pediu.
  it("tipo desconhecido ou vazio cai no feed", () => {
    expect(formatoDoTipo(null)).toBe("feed");
    expect(formatoDoTipo(undefined)).toBe("feed");
    expect(formatoDoTipo("carrossel-novo")).toBe("feed");
  });
});

describe("caminhos dos formatos", () => {
  it("toda etapa de todo caminho existe no vocabulário", () => {
    for (const f of FORMATOS) {
      for (const e of ETAPAS_DO_FORMATO[f]) {
        expect(ETAPAS as readonly string[]).toContain(e);
      }
    }
  });

  it("os dois começam na Entrada e terminam em Pronta", () => {
    for (const f of FORMATOS) {
      const caminho = ETAPAS_DO_FORMATO[f];
      expect(primeiraEtapa(f)).toBe("entrada");
      expect(caminho[caminho.length - 1]).toBe("pronta");
    }
  });

  it("feed não passa por roteiro nem storyboard", () => {
    expect(etapaDoFormato("roteiro", "feed")).toBe(false);
    expect(etapaDoFormato("storyboard", "feed")).toBe(false);
    expect(etapaDoFormato("redacao", "feed")).toBe(true);
  });

  it("stories não passa por redação nem revisão de copy", () => {
    expect(etapaDoFormato("redacao", "stories")).toBe(false);
    expect(etapaDoFormato("revisao_copy", "stories")).toBe(false);
    expect(etapaDoFormato("roteiro", "stories")).toBe(true);
    expect(etapaDoFormato("storyboard", "stories")).toBe(true);
  });

  it("as pontas e a aprovação do meio são compartilhadas", () => {
    for (const e of ["entrada", "adaptacao", "aprovacao_copy", "design", "pronta"] as const) {
      expect(formatoExclusivoDaEtapa(e)).toBeNull();
    }
    expect(formatoExclusivoDaEtapa("redacao")).toBe("feed");
    expect(formatoExclusivoDaEtapa("roteiro")).toBe("stories");
  });

  // A regra que evita alarme falso na linha do tempo do card: cada um só olha
  // para trás no caminho dele.
  it("as anteriores saem do caminho do formato", () => {
    expect(anterioresNoFormato("design", "feed")).toEqual([
      "entrada",
      "adaptacao",
      "redacao",
      "revisao_copy",
      "aprovacao_copy",
    ]);
    expect(anterioresNoFormato("design", "stories")).toEqual([
      "entrada",
      "adaptacao",
      "roteiro",
      "storyboard",
      "aprovacao_copy",
    ]);
    expect(anterioresNoFormato("entrada", "stories")).toEqual([]);
  });
});

describe("rotuloNoFormato", () => {
  it("a mesma etapa tem nome diferente em cada caminho", () => {
    expect(rotuloNoFormato("design", "feed", "Design")).toBe("Design");
    expect(rotuloNoFormato("design", "stories", "Design")).toBe("Geração das cenas");
    expect(rotuloNoFormato("aprovacao_copy", "stories", "Aprovação da copy")).toBe(
      "Aprovação do roteiro"
    );
  });

  it("etapa sem nome próprio no formato devolve o padrão", () => {
    expect(rotuloNoFormato("entrada", "stories", "Entrada")).toBe("Entrada");
  });

  it("todo formato tem rótulo e descrição", () => {
    for (const f of FORMATOS) {
      expect(ROTULO_FORMATO[f].label.length).toBeGreaterThan(0);
      expect(ROTULO_FORMATO[f].descricao.length).toBeGreaterThan(0);
    }
  });
});
