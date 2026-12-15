import { describe, expect, it } from "vitest";
import {
  algumaDecisaoEm,
  chaveDaDecisao,
  DECISOES,
  decisaoDaEtapa,
  decisoesForaDoPadrao,
  modoDaDecisao,
  modoDaEtapa,
  modoDoGestor,
  MODOS_GESTOR,
  ROTULO_DECISAO,
  ROTULO_MODO,
} from "./gestor-modo";
import { ETAPAS } from "./etapas";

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

describe("modoDaDecisao", () => {
  it("sem nada configurado, toda decisão segue o posto geral", () => {
    for (const d of DECISOES) {
      expect(modoDaDecisao({ gestor_modo: "consultor" }, d)).toBe("consultor");
    }
  });

  // O pedido que criou isto: o gestor decide tudo, menos mandar ao ar.
  it("a decisão configurada ganha do geral", () => {
    const s = { gestor_modo: "auto", [chaveDaDecisao("publicar")]: "off" };
    expect(modoDaDecisao(s, "publicar")).toBe("off");
    expect(modoDaDecisao(s, "redacao")).toBe("auto");
    expect(modoDaDecisao(s, "aprovacao_arte")).toBe("auto");
  });

  it("e o contrário também: tudo parado, menos uma decisão", () => {
    const s = { gestor_modo: "off", [chaveDaDecisao("design")]: "auto" };
    expect(modoDaDecisao(s, "design")).toBe("auto");
    expect(modoDaDecisao(s, "redacao")).toBe("off");
  });

  // Quem está com o autopilot ligado hoje não pode acordar com ele desligado
  // só porque a chave mudou de nome.
  it("automacao_gestor ligada continua significando publicação automática", () => {
    expect(modoDaDecisao({ automacao_gestor: "on" }, "publicar")).toBe("auto");
    expect(modoDaDecisao({ automacao_gestor: "on" }, "redacao")).toBe("off");
  });

  // Mas quem foi na tela e escolheu um posto já disse o que queria: a chave
  // velha não pode desfazer a escolha nova.
  it("o posto geral escolhido na tela ganha da chave antiga", () => {
    expect(modoDaDecisao({ gestor_modo: "off", automacao_gestor: "on" }, "publicar")).toBe("off");
  });

  it("valor estranho na chave da decisão cai no geral, não liga nada sozinho", () => {
    expect(modoDaDecisao({ gestor_modo: "off", [chaveDaDecisao("publicar")]: "turbo" }, "publicar")).toBe(
      "off",
    );
  });

  it("toda decisão tem rótulo", () => {
    for (const d of DECISOES) {
      expect(ROTULO_DECISAO[d].curto.length).toBeGreaterThan(0);
      expect(ROTULO_DECISAO[d].frase.length).toBeGreaterThan(0);
    }
  });
});

describe("decisaoDaEtapa", () => {
  // A trava que impede uma etapa nova de nascer sem posto: quem acrescentar
  // uma etapa ao fluxo e esquecer da decisão vê este teste quebrar, em vez de
  // descobrir meses depois que o gestor nunca tocou naqueles cards.
  it("toda etapa do fluxo tem decisão, menos pronta", () => {
    for (const e of ETAPAS) {
      if (e === "pronta") {
        expect(decisaoDaEtapa(e)).toBeNull();
        continue;
      }
      expect(decisaoDaEtapa(e)).toBe(e);
    }
  });

  it("etapa que não existe não vira decisão", () => {
    expect(decisaoDaEtapa("inventada")).toBeNull();
    expect(modoDaEtapa({ gestor_modo: "auto" }, "inventada")).toBe("off");
  });

  it("publicar não é etapa do quadro", () => {
    expect((ETAPAS as readonly string[]).includes("publicar")).toBe(false);
  });
});

describe("resumo para a tela", () => {
  it("algumaDecisaoEm enxerga a exceção, não só o geral", () => {
    const s = { gestor_modo: "off", [chaveDaDecisao("design")]: "consultor" };
    expect(algumaDecisaoEm(s, "consultor")).toBe(true);
    expect(algumaDecisaoEm(s, "auto")).toBe(false);
    expect(algumaDecisaoEm({ gestor_modo: "off" }, "consultor")).toBe(false);
  });

  it("decisoesForaDoPadrao lista só o que foge do geral", () => {
    const fora = decisoesForaDoPadrao({ gestor_modo: "auto", [chaveDaDecisao("publicar")]: "off" });
    expect(fora).toEqual([{ decisao: "publicar", modo: "off" }]);
    expect(decisoesForaDoPadrao({ gestor_modo: "consultor" })).toEqual([]);
  });
});
