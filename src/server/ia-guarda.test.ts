import { describe, expect, it } from "vitest";
import { mensagemDePausa } from "./publicavel";

describe("mensagemDePausa", () => {
  it("marca pronta: IA liberada (null)", () => {
    expect(mensagemDePausa({ ok: true, faltando: [], canais: ["instagram"] })).toBeNull();
  });

  it("marca sem conta e sem horário: diz o que falta e aponta o passo a passo", () => {
    const msg = mensagemDePausa({
      ok: false,
      canais: [],
      faltando: [
        { chave: "conta", texto: "conta do Instagram não conectada" },
        { chave: "horario", texto: "nenhum horário de publicação definido" },
      ],
    });
    expect(msg).toContain("IA pausada");
    expect(msg).toContain("conta do Instagram não conectada");
    expect(msg).toContain("nenhum horário de publicação definido");
    expect(msg).toContain("passo a passo");
  });
});
