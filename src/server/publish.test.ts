import { describe, it, expect, vi } from "vitest";
import { publishPost } from "./publish";

const brand = { id: "b1", slug: "itbooster", ig_user_id: "IG1", ig_token: "T", nome: "IT Booster" } as any;

function deps(overrides: any = {}) {
  return {
    getPost: vi.fn().mockResolvedValue({ id: "p1", brand_id: "b1", status: "approved", media: ["https://img/1.jpg"], legenda: "oi", hashtags: ["a"] }),
    getBrand: vi.fn().mockResolvedValue(brand),
    getBrandById: vi.fn().mockResolvedValue(brand),
    publishImages: vi.fn().mockResolvedValue({ mediaId: "M1", permalink: "https://insta/p/x" }),
    setPostStatus: vi.fn().mockResolvedValue(undefined),
    logPublish: vi.fn().mockResolvedValue(undefined),
    marcarIgConferido: vi.fn().mockResolvedValue(undefined),
    marcarIgRecusado: vi.fn().mockResolvedValue(undefined),
    notificar: vi.fn().mockResolvedValue(undefined),
    env: {},
    ...overrides,
  };
}

const RECUSA = 'Graph API 400: {"error":{"message":"Error validating access token","type":"OAuthException","code":190}}';

describe("publishPost", () => {
  it("publica post aprovado e marca published", async () => {
    const d = deps();
    const r = await publishPost("p1", d as any);
    expect(r).toEqual({ ok: true, url: "https://insta/p/x" });
    expect(d.publishImages).toHaveBeenCalledWith({ igUserId: "IG1", token: "T" }, ["https://img/1.jpg"], "oi\n\n#a");
    expect(d.setPostStatus).toHaveBeenCalledWith("p1", "published", { external_url: "https://insta/p/x" });
  });

  it("recusa post nao aprovado", async () => {
    const d = deps({ getPost: vi.fn().mockResolvedValue({ id: "p1", status: "draft", brand_id: "b1", media: ["a"], legenda: "", hashtags: [] }) });
    const r = await publishPost("p1", d as any);
    expect(r).toEqual({ ok: false, error: "not_approved" });
    expect(d.publishImages).not.toHaveBeenCalled();
  });

  it("em falha do graph marca failed", async () => {
    const d = deps({ publishImages: vi.fn().mockRejectedValue(new Error("boom")) });
    const r = await publishPost("p1", d as any);
    expect(r).toEqual({ ok: false, error: "boom" });
    expect(d.setPostStatus).toHaveBeenCalledWith("p1", "failed", { erro: "boom" });
  });

  it("post publicado conta como conferência da credencial", async () => {
    const d = deps();
    await publishPost("p1", d as any);
    expect(d.marcarIgConferido).toHaveBeenCalledWith("b1");
    expect(d.marcarIgRecusado).not.toHaveBeenCalled();
  });

  it("token recusado pela Meta marca a marca, e não só o post", async () => {
    const d = deps({ publishImages: vi.fn().mockRejectedValue(new Error(RECUSA)) });
    const r = await publishPost("p1", d as any);
    expect(r.ok).toBe(false);
    expect(d.marcarIgRecusado).toHaveBeenCalledWith("b1");
  });

  it("falha que não é de token deixa a marca em paz", async () => {
    // O ponto da trava: imagem fora do ar para UM post, não a produção inteira
    // da marca até alguém reconectar a conta sem motivo.
    const d = deps({ publishImages: vi.fn().mockRejectedValue(new Error("Graph API 400: the image is not accessible")) });
    await publishPost("p1", d as any);
    expect(d.marcarIgRecusado).not.toHaveBeenCalled();
  });

  it("falha de publicação avisa o time", async () => {
    const d = deps({ publishImages: vi.fn().mockRejectedValue(new Error("boom")) });
    await publishPost("p1", d as any);
    expect(d.notificar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: "acao", href: "/posts/p1" })
    );
  });

  it("publicação que deu certo não avisa ninguém", async () => {
    const d = deps();
    await publishPost("p1", d as any);
    expect(d.notificar).not.toHaveBeenCalled();
  });

  it("carimbo que falha não derruba post que já saiu", async () => {
    // Sem o catch próprio em volta do carimbo, este erro cairia no catch de
    // fora e marcaria como `failed` um post que está publicado no Instagram.
    const d = deps({ marcarIgConferido: vi.fn().mockRejectedValue(new Error("banco fora")) });
    const r = await publishPost("p1", d as any);
    expect(r).toEqual({ ok: true, url: "https://insta/p/x" });
    expect(d.setPostStatus).toHaveBeenCalledWith("p1", "published", { external_url: "https://insta/p/x" });
    expect(d.setPostStatus).not.toHaveBeenCalledWith("p1", "failed", expect.anything());
  });
});
