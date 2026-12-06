import { describe, expect, it } from "vitest";
import { usernameInstagram } from "./instagram";

describe("username do Instagram", () => {
  it("aceita o handle cru, com @ e com espaço sobrando", () => {
    expect(usernameInstagram("rdstation")).toBe("rdstation");
    expect(usernameInstagram("@rdstation")).toBe("rdstation");
    expect(usernameInstagram("  @RDStation  ")).toBe("rdstation");
  });

  it("tira o handle da URL, inclusive a do botão compartilhar", () => {
    expect(usernameInstagram("https://www.instagram.com/rdstation/")).toBe("rdstation");
    expect(usernameInstagram("instagram.com/rdstation")).toBe("rdstation");
    expect(usernameInstagram("https://instagram.com/rdstation/?igsh=MXY2cg%3D%3D")).toBe("rdstation");
  });

  it("recusa link de post e de reel, que não são perfil", () => {
    expect(usernameInstagram("https://www.instagram.com/p/DgnME__jLUA/")).toBeNull();
    expect(usernameInstagram("https://www.instagram.com/reel/ABC123/")).toBeNull();
  });

  it("recusa lixo e caractere que a Meta não permite", () => {
    expect(usernameInstagram("")).toBeNull();
    expect(usernameInstagram("   ")).toBeNull();
    expect(usernameInstagram("perfil com espaço")).toBeNull();
    expect(usernameInstagram("a".repeat(31))).toBeNull();
  });

  it("mantém ponto e underline, que são válidos no handle", () => {
    expect(usernameInstagram("@it.booster_oficial")).toBe("it.booster_oficial");
  });
});
