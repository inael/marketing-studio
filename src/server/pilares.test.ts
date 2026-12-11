import { describe, it, expect } from "vitest";
import {
  distribuir,
  conferirPilares,
  fixoDeReserva,
  vagasDinamicas,
  PILARES_PADRAO,
  type Pilar,
} from "./pilares";

const p = (chave: string, peso: number, tipo: Pilar["tipo"] = "fixo", ordem = 1, ativo = true): Pilar => ({
  chave,
  nome: chave,
  tipo,
  peso,
  descricao: "",
  ativo,
  ordem,
});

describe("distribuir", () => {
  it("o esqueleto padrão em 7 posts dá a proporção da spec", () => {
    const v = distribuir(PILARES_PADRAO, 7);
    const mapa = Object.fromEntries(v.map((x) => [x.pilar.chave, x.vagas]));
    expect(mapa).toEqual({ servico: 2, noticia: 2, prova: 1, bastidor: 1, concorrente: 1 });
  });

  it("a soma das vagas é sempre o total pedido", () => {
    for (const total of [1, 2, 3, 5, 7, 10, 13, 21]) {
      const soma = distribuir(PILARES_PADRAO, total).reduce((s, v) => s + v.vagas, 0);
      expect(soma, `total ${total}`).toBe(total);
    }
  });

  it("peso 2 recebe o dobro de um peso 1", () => {
    const v = distribuir([p("a", 2, "fixo", 1), p("b", 1, "fixo", 2)], 6);
    expect(v.find((x) => x.pilar.chave === "a")?.vagas).toBe(4);
    expect(v.find((x) => x.pilar.chave === "b")?.vagas).toBe(2);
  });

  it("com uma vaga só, quem tem maior peso leva", () => {
    const v = distribuir(PILARES_PADRAO, 1);
    expect(v).toHaveLength(1);
    expect(v[0].pilar.peso).toBe(2);
  });

  it("empate de peso resolve pela ordem da marca, sempre igual", () => {
    const pilares = [p("b", 1, "fixo", 2), p("a", 1, "fixo", 1)];
    expect(distribuir(pilares, 1)[0].pilar.chave).toBe("a");
    // de novo, para provar que não depende da ordem do array de entrada
    expect(distribuir([...pilares].reverse(), 1)[0].pilar.chave).toBe("a");
  });

  it("pilar inativo não recebe vaga", () => {
    const v = distribuir([p("a", 2, "fixo", 1), p("b", 5, "fixo", 2, false)], 4);
    expect(v).toHaveLength(1);
    expect(v[0].pilar.chave).toBe("a");
  });

  it("peso zero não recebe vaga", () => {
    const v = distribuir([p("a", 1, "fixo", 1), p("b", 0, "fixo", 2)], 3);
    expect(v.map((x) => x.pilar.chave)).toEqual(["a"]);
  });

  it("sem pilar ativo, ou sem posts, devolve lista vazia", () => {
    expect(distribuir([], 5)).toEqual([]);
    expect(distribuir(PILARES_PADRAO, 0)).toEqual([]);
    expect(distribuir(PILARES_PADRAO, -3)).toEqual([]);
  });
});

describe("vagasDinamicas", () => {
  it("conta só o que depende de sinal lá fora", () => {
    // no padrão com 7: noticia 2 + concorrente 1
    expect(vagasDinamicas(distribuir(PILARES_PADRAO, 7))).toBe(3);
  });
});

describe("fixoDeReserva", () => {
  it("é o pilar fixo de maior peso", () => {
    expect(fixoDeReserva(PILARES_PADRAO)?.chave).toBe("servico");
  });

  it("devolve null quando só há pilar dinâmico", () => {
    expect(fixoDeReserva([p("n", 2, "dinamico", 1)])).toBeNull();
  });
});

describe("conferirPilares", () => {
  it("o esqueleto padrão não tem problema", () => {
    expect(conferirPilares(PILARES_PADRAO)).toEqual([]);
  });

  it("zero pilar ativo é erro, não aviso", () => {
    const r = conferirPilares([p("a", 1, "fixo", 1, false)]);
    expect(r[0].nivel).toBe("erro");
  });

  it("mais de 5 ativos avisa sobre diluição, sem impedir", () => {
    const seis = Array.from({ length: 6 }, (_, i) => p(`p${i}`, 1, "fixo", i));
    const r = conferirPilares(seis);
    expect(r).toHaveLength(1);
    expect(r[0].nivel).toBe("aviso");
    expect(r[0].texto).toContain("diluir");
  });

  it("todos com peso zero é erro: nenhuma vaga sairia", () => {
    const r = conferirPilares([p("a", 0, "fixo", 1), p("b", 0, "fixo", 2)]);
    expect(r.some((x) => x.nivel === "erro")).toBe(true);
  });

  it("só pilares dinâmicos avisa sobre o dia sem sinal", () => {
    const r = conferirPilares([p("n", 2, "dinamico", 1), p("c", 1, "dinamico", 2)]);
    expect(r.some((x) => x.texto.includes("dia sem sinal"))).toBe(true);
  });
});

describe("distribuir: o pilar calado há mais tempo ganha a sobra", () => {
  const p = (chave: string, peso: number, ordem: number): Pilar => ({
    chave,
    nome: chave,
    tipo: "fixo",
    peso,
    descricao: "",
    ativo: true,
    ordem,
  });

  // o caso real: três pilares de peso 2 e só duas vagas por ciclo
  const TRES_EMPATADOS = [p("servico", 2, 1), p("noticia", 2, 4), p("portfolio", 2, 5)];

  it("sem histórico, o de maior ordem fica de fora (comportamento antigo)", () => {
    const v = distribuir(TRES_EMPATADOS, 2);
    expect(v.map((x) => x.pilar.chave).sort()).toEqual(["noticia", "servico"]);
  });

  it("com histórico, o que nunca apareceu entra na frente", () => {
    const v = distribuir(TRES_EMPATADOS, 2, {
      servico: "2026-12-11T08:00:00Z",
      noticia: "2026-12-11T08:00:00Z",
      // portfolio nunca usado
    });
    expect(v.map((x) => x.pilar.chave)).toContain("portfolio");
  });

  it("entre usados, o mais antigo entra primeiro", () => {
    const v = distribuir(TRES_EMPATADOS, 1, {
      servico: "2026-12-11T08:00:00Z",
      noticia: "2026-12-01T08:00:00Z",
      portfolio: "2026-12-05T08:00:00Z",
    });
    expect(v.map((x) => x.pilar.chave)).toEqual(["noticia"]);
  });

  it("em três dias seguidos, os três pilares aparecem", () => {
    const hist: Record<string, string> = {};
    const vistos = new Set<string>();
    for (let dia = 1; dia <= 3; dia++) {
      for (const v of distribuir(TRES_EMPATADOS, 2, hist)) {
        vistos.add(v.pilar.chave);
        hist[v.pilar.chave] = `2026-12-0${dia}T08:00:00Z`;
      }
    }
    expect(vistos.size).toBe(3);
  });

  it("o histórico não altera a quantidade total de vagas", () => {
    const v = distribuir(TRES_EMPATADOS, 2, { portfolio: null });
    expect(v.reduce((s, x) => s + x.vagas, 0)).toBe(2);
  });

  it("data inválida no histórico conta como nunca usado", () => {
    const v = distribuir(TRES_EMPATADOS, 1, {
      servico: "2026-12-01T08:00:00Z",
      noticia: "2026-12-01T08:00:00Z",
      portfolio: "nunca",
    });
    expect(v.map((x) => x.pilar.chave)).toEqual(["portfolio"]);
  });
});
