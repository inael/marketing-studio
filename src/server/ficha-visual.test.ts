import { describe, it, expect } from "vitest";
import {
  estadoDaFicha,
  trechoDoLocal,
  trechoDaFicha,
  ANGULOS,
  ANGULOS_ESSENCIAIS,
  type Foto,
} from "./ficha-visual";

const f = (angulo: Foto["angulo"], url = "https://r2/x.jpg"): Foto => ({ angulo, url });

describe("estadoDaFicha", () => {
  it("ficha vazia não é utilizável e cobra os três essenciais", () => {
    const e = estadoDaFicha([]);
    expect(e.preenchidos).toBe(0);
    expect(e.total).toBe(8);
    expect(e.utilizavel).toBe(false);
    expect(e.faltamEssenciais).toEqual(ANGULOS_ESSENCIAIS);
  });

  it("os três essenciais bastam para ser utilizável", () => {
    const e = estadoDaFicha(ANGULOS_ESSENCIAIS.map((a) => f(a)));
    expect(e.utilizavel).toBe(true);
    expect(e.faltamEssenciais).toEqual([]);
    // e ainda faltam cinco para a ficha completa
    expect(e.preenchidos).toBe(3);
  });

  it("muitas fotos sem um essencial ainda não é utilizável", () => {
    const semCorpo = ANGULOS.filter((a) => a !== "corpo_frente").map((a) => f(a));
    const e = estadoDaFicha(semCorpo);
    expect(e.preenchidos).toBe(7);
    expect(e.utilizavel).toBe(false);
    expect(e.faltamEssenciais).toEqual(["corpo_frente"]);
  });

  it("foto com url vazia não conta", () => {
    const e = estadoDaFicha([f("rosto_frente", ""), f("rosto_perfil_dir"), f("corpo_frente")]);
    expect(e.preenchidos).toBe(2);
    expect(e.utilizavel).toBe(false);
  });

  it("ângulo repetido conta uma vez só", () => {
    const e = estadoDaFicha([f("rosto_frente"), f("rosto_frente", "https://r2/y.jpg")]);
    expect(e.preenchidos).toBe(1);
  });
});

describe("trechoDoLocal", () => {
  // Inventar "num escritório moderno" é o que fazia toda peça parecer banco
  // de imagens. Sem lugar real, o prompt não diz nada sobre o lugar.
  it("sem local cadastrado não inventa ambiente", () => {
    expect(trechoDoLocal([])).toBe("");
    expect(trechoDoLocal([{ url: "", legenda: "recepção" }])).toBe("");
  });

  it("com local sem legenda, cita as fotos de referência", () => {
    const t = trechoDoLocal([{ url: "https://r2/a.jpg", legenda: null }]);
    expect(t).toContain("ambiente real da empresa");
    expect(t).not.toContain("()");
  });

  it("com legendas, nomeia os ambientes", () => {
    const t = trechoDoLocal([
      { url: "https://r2/a.jpg", legenda: "recepção" },
      { url: "https://r2/b.jpg", legenda: "sala de reunião" },
    ]);
    expect(t).toContain("recepção, sala de reunião");
  });

  it("legenda em branco não vira entrada vazia na lista", () => {
    const t = trechoDoLocal([
      { url: "https://r2/a.jpg", legenda: "  " },
      { url: "https://r2/b.jpg", legenda: "fachada" },
    ]);
    expect(t).toContain("(fachada)");
  });
});

describe("trechoDaFicha", () => {
  it("sem foto nenhuma não diz nada sobre referência", () => {
    expect(trechoDaFicha([], "Bruna")).toBe("");
  });

  it("cita o nome, a quantidade e os ângulos", () => {
    const t = trechoDaFicha([f("rosto_frente"), f("corpo_frente")], "Bruna");
    expect(t).toContain("Bruna");
    expect(t).toContain("2 fotos");
    expect(t).toContain("rosto de frente");
    expect(t).toContain("corpo de frente");
  });
});
