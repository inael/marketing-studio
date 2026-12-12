import { describe, expect, it } from "vitest";
import { modoDoGestor, MODOS_GESTOR, ROTULO_MODO } from "./gestor-modo";

describe("modoDoGestor", () => {
  it("usa gestor_modo quando ele existe", () => {
    expect(modoDoGestor({ gestor_modo: "consultor" })).toBe("consultor");
    expect(modoDoGestor({ gestor_modo: "auto" })).toBe("auto");
    expect(modoDoGestor({ gestor_modo: "off" })).toBe("off");
  });

  // A regra que importa: quem tinha a automação ligada pela chave booleana
  // antiga não pode acordar com ela desligada depois do deploy dos três postos.
  it("cai na chave booleana antiga quando o modo não foi gravado ainda", () => {
    expect(modoDoGestor({ auto_aprovar_no_prazo: "on" })).toBe("auto");
    expect(modoDoGestor({ auto_aprovar_no_prazo: "off" })).toBe("off");
  });

  it("sem nenhuma das duas chaves, fica desligado", () => {
    expect(modoDoGestor({})).toBe("off");
  });

  // Valor estranho no banco (digitado à mão, migração torta) não pode ligar a
  // automação por acidente: ele volta a cair na chave antiga.
  it("ignora valor fora da lista", () => {
    expect(modoDoGestor({ gestor_modo: "turbo" })).toBe("off");
    expect(modoDoGestor({ gestor_modo: "turbo", auto_aprovar_no_prazo: "on" })).toBe("auto");
  });

  it("gestor_modo ganha da chave antiga quando as duas discordam", () => {
    expect(modoDoGestor({ gestor_modo: "off", auto_aprovar_no_prazo: "on" })).toBe("off");
    expect(modoDoGestor({ gestor_modo: "consultor", auto_aprovar_no_prazo: "on" })).toBe("consultor");
  });

  it("todo modo tem rótulo curto e frase", () => {
    for (const m of MODOS_GESTOR) {
      expect(ROTULO_MODO[m].curto.length).toBeGreaterThan(0);
      expect(ROTULO_MODO[m].frase.length).toBeGreaterThan(0);
    }
  });
});
