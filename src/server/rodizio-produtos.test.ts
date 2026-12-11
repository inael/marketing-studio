import { describe, it, expect } from "vitest";
import { proximoProduto, proximosProdutos, type Produto } from "./rodizio-produtos";

const p = (slug: string): Produto => ({ slug, nome: slug, descricao: `o que o ${slug} faz` });

const TRES = [p("usetokia"), p("jetsend"), p("simpleszap")];

describe("rodízio de produtos da casa", () => {
  it("sem produto algum não inventa escolha", () => {
    expect(proximoProduto([])).toBeNull();
    expect(proximosProdutos([], {}, 3)).toEqual([]);
  });

  it("produto nunca publicado vem antes de qualquer um já publicado", () => {
    const hoje = new Date("2026-12-10T12:00:00Z");
    const historico = { usetokia: hoje, jetsend: new Date("2020-01-01T00:00:00Z") };
    // simpleszap nunca apareceu: ganha do jetsend, que apareceu há 6 anos
    expect(proximoProduto(TRES, historico)?.slug).toBe("simpleszap");
  });

  it("entre produtos já publicados, escolhe o mais antigo", () => {
    const historico = {
      usetokia: "2026-12-09T10:00:00Z",
      jetsend: "2026-12-01T10:00:00Z",
      simpleszap: "2026-12-05T10:00:00Z",
    };
    expect(proximoProduto(TRES, historico)?.slug).toBe("jetsend");
  });

  it("empate resolve por slug, então a escolha é sempre a mesma", () => {
    const historico = { usetokia: "2026-12-01T10:00:00Z", jetsend: "2026-12-01T10:00:00Z" };
    const a = proximoProduto([p("usetokia"), p("jetsend")], historico);
    const b = proximoProduto([p("jetsend"), p("usetokia")], historico);
    expect(a?.slug).toBe("jetsend");
    expect(b?.slug).toBe("jetsend");
  });

  it("data inválida conta como nunca publicado, e não derruba a ordenação", () => {
    const historico = { usetokia: "data que não existe", jetsend: "2026-12-01T10:00:00Z" };
    expect(proximoProduto([p("usetokia"), p("jetsend")], historico)?.slug).toBe("usetokia");
  });

  it("duas vagas no mesmo dia não repetem o mesmo produto", () => {
    const historico = { usetokia: "2026-12-09T10:00:00Z" };
    const lote = proximosProdutos(TRES, historico, 2);
    expect(lote).toHaveLength(2);
    expect(new Set(lote.map((x) => x.slug)).size).toBe(2);
    expect(lote.map((x) => x.slug)).not.toContain("usetokia");
  });

  it("pedir mais vagas do que existem produtos devolve só o que há", () => {
    expect(proximosProdutos(TRES, {}, 10)).toHaveLength(3);
  });

  it("todos nunca publicados: a ordem é alfabética e estável", () => {
    expect(proximosProdutos(TRES, {}, 3).map((x) => x.slug)).toEqual(["jetsend", "simpleszap", "usetokia"]);
  });

  it("ao longo de três dias, todo produto aparece uma vez", () => {
    const historico: Record<string, string> = {};
    const vistos: string[] = [];
    for (let dia = 1; dia <= 3; dia++) {
      const escolhido = proximoProduto(TRES, historico)!;
      vistos.push(escolhido.slug);
      historico[escolhido.slug] = `2026-12-0${dia}T10:00:00Z`;
    }
    expect(new Set(vistos).size).toBe(3);
  });
});
