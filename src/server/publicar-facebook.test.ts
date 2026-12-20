import { describe, it, expect, vi } from "vitest";
import { ecoarNoFacebook, CHAVE_FACEBOOK, type MarcaFb } from "./publicar-facebook";

const marca: MarcaFb = {
  id: "b1",
  slug: "itbooster",
  ig_token: "tok",
  fb_page_id: "123",
};
const feed = { tipo: "feed", media: ["https://x/1.jpg"], caption: "oi" };

/** o par de dependências que o módulo recebe, com o Facebook sempre bem-sucedido */
function deps(settings: Record<string, string>) {
  const publishFacebookPhotos = vi.fn(async () => ({ postId: "p1", permalink: "https://fb/p1" }));
  return {
    getSettings: (async () => settings) as never,
    publishFacebookPhotos: publishFacebookPhotos as never,
    espiao: publishFacebookPhotos,
  };
}

describe("eco no Facebook", () => {
  it("não publica nada com a chave desligada", async () => {
    const d = deps({});
    const r = await ecoarNoFacebook(marca, feed, d);
    expect(r).toEqual({ ok: false, motivo: "desligado" });
    expect(d.espiao).not.toHaveBeenCalled();
  });

  it("não publica com a chave em qualquer coisa que não seja 'on'", async () => {
    const d = deps({ [CHAVE_FACEBOOK]: "true" });
    const r = await ecoarNoFacebook(marca, feed, d);
    expect(r.ok).toBe(false);
    expect(d.espiao).not.toHaveBeenCalled();
  });

  it("publica o feed quando ligada", async () => {
    const d = deps({ [CHAVE_FACEBOOK]: "on" });
    const r = await ecoarNoFacebook(marca, feed, d);
    expect(r).toEqual({ ok: true, postId: "p1", permalink: "https://fb/p1" });
    expect(d.espiao).toHaveBeenCalledWith({ pageId: "123", token: "tok" }, ["https://x/1.jpg"], "oi");
  });

  it.each(["story", "reel"])("pula %s, que tem fluxo próprio no Facebook", async (tipo) => {
    const d = deps({ [CHAVE_FACEBOOK]: "on" });
    const r = await ecoarNoFacebook(marca, { ...feed, tipo }, d);
    expect(r.ok).toBe(false);
    expect(d.espiao).not.toHaveBeenCalled();
  });

  it("pula post sem imagem em vez de chamar a Graph com lista vazia", async () => {
    const d = deps({ [CHAVE_FACEBOOK]: "on" });
    const r = await ecoarNoFacebook(marca, { ...feed, media: [] }, d);
    expect(r).toEqual({ ok: false, motivo: "post sem imagem" });
    expect(d.espiao).not.toHaveBeenCalled();
  });

  it("pula marca sem Página em vez de adivinhar outra", async () => {
    const d = deps({ [CHAVE_FACEBOOK]: "on" });
    // sem fb_page_id E sem token: não há como descobrir a Página
    const r = await ecoarNoFacebook({ ...marca, fb_page_id: null, ig_token: null }, feed, d);
    expect(r.ok).toBe(false);
    expect(d.espiao).not.toHaveBeenCalled();
  });

  it("engole o erro da Graph: o post do Instagram já está no ar", async () => {
    const quebrado = {
      getSettings: (async () => ({ [CHAVE_FACEBOOK]: "on" })) as never,
      publishFacebookPhotos: (async () => {
        throw new Error("Graph API 400: permissao negada");
      }) as never,
    };
    const r = await ecoarNoFacebook(marca, feed, quebrado);
    // o que importa é que NÃO lançou: quem chama está no meio de uma
    // publicação bem-sucedida e não tem o que fazer com uma exceção
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toContain("permissao negada");
  });

  it("manda o carrossel inteiro, não só a primeira imagem", async () => {
    const d = deps({ [CHAVE_FACEBOOK]: "on" });
    const tres = ["https://x/1.jpg", "https://x/2.jpg", "https://x/3.jpg"];
    await ecoarNoFacebook(marca, { ...feed, media: tres }, d);
    expect(d.espiao).toHaveBeenCalledWith(expect.anything(), tres, "oi");
  });
});
