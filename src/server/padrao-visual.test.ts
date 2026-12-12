import { describe, expect, it } from "vitest";
import { referenciasMudas, trechoDoPadraoVisual } from "./padrao-visual";

describe("trechoDoPadraoVisual", () => {
  it("sem referência nenhuma, não inventa frase", () => {
    expect(trechoDoPadraoVisual([], "Notícia")).toBe("");
  });

  /**
   * A regra que importa: o modelo de imagem recebe texto, então referência sem
   * nota não guia nada. Montar "siga as 6 referências" faria acreditar que o
   * padrão foi aplicado quando nada dele chegou ao prompt.
   */
  it("referência sem nota não produz trecho", () => {
    expect(trechoDoPadraoVisual([{ nota: null }, { nota: "   " }], "Notícia")).toBe("");
  });

  it("usa só as notas escritas, e diz o tipo quando há um", () => {
    const t = trechoDoPadraoVisual(
      [{ nota: "manchete em caixa alta no topo" }, { nota: null }, { nota: "tarja da marca embaixo" }],
      "Notícia"
    );
    expect(t).toContain("para post do tipo Notícia");
    expect(t).toContain("manchete em caixa alta no topo");
    expect(t).toContain("tarja da marca embaixo");
  });

  it("sem tipo, fala da marca", () => {
    expect(trechoDoPadraoVisual([{ nota: "paleta fria" }], null)).toContain("desta marca");
  });

  // Duas pessoas anotam a mesma coisa em duas imagens parecidas; repetir isso no
  // prompt não aperta nada, só gasta contexto.
  it("não repete a mesma nota duas vezes", () => {
    const t = trechoDoPadraoVisual([{ nota: "fundo branco" }, { nota: "fundo branco" }], null);
    expect(t.match(/fundo branco/g)).toHaveLength(1);
  });

  // A nota é escrita à mão e costuma terminar em ponto; sem isto o prompt saía
  // com "fundo branco.; manchete no topo.." no meio da frase.
  it("junta as notas sem pontuação duplicada", () => {
    const t = trechoDoPadraoVisual([{ nota: "fundo branco." }, { nota: "manchete no topo;" }], null);
    expect(t).not.toMatch(/[.;]{2}/);
    expect(t).toContain("fundo branco; manchete no topo.");
  });
});

describe("referenciasMudas", () => {
  it("conta as que não chegam ao prompt", () => {
    expect(referenciasMudas([{ nota: "a" }, { nota: null }, { nota: " " }])).toBe(2);
    expect(referenciasMudas([])).toBe(0);
  });
});
