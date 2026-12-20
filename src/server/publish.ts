import { getPost, setPostStatus } from "./posts";
import { publishImages, publishReelPost, publishStoryPost } from "./graph";
import { formatCaption } from "@/lib/caption";
import { sql } from "./db";
import { credencialDa, ehTokenRecusado, marcarIgConferido, marcarIgRecusado } from "./credencial-ig";
import { notificar } from "./notificacoes";
import { ecoarNoFacebook } from "./publicar-facebook";

async function getBrandById(id: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [b] = await sql<any[]>`select * from brands where id=${id}`;
  return b ?? null;
}
async function logPublish(postId: string, rede: string, status: string, externalId: string | null, erro: string | null) {
  await sql`insert into publish_logs (post_id, rede, status, external_id, erro) values (${postId}, ${rede}, ${status}, ${externalId}, ${erro})`;
}

type Deps = {
  getPost: typeof getPost;
  getBrandById: typeof getBrandById;
  publishImages: typeof publishImages;
  setPostStatus: typeof setPostStatus;
  logPublish: typeof logPublish;
  marcarIgConferido: typeof marcarIgConferido;
  marcarIgRecusado: typeof marcarIgRecusado;
  notificar: typeof notificar;
  ecoarNoFacebook: typeof ecoarNoFacebook;
  env: Record<string, string | undefined>;
};
const realDeps: Deps = {
  getPost,
  getBrandById,
  publishImages,
  setPostStatus,
  logPublish,
  marcarIgConferido,
  marcarIgRecusado,
  notificar,
  ecoarNoFacebook,
  env: process.env,
};

// A escolha da credencial mora em `credencial-ig.ts`, junto com a varredura e
// com o carimbo, porque as três precisam concordar sobre QUAL credencial é a
// desta marca. Enquanto a regra estava copiada aqui, conferir uma credencial e
// publicar com outra era uma troca de `if` de distância.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveAccount(brand: any, env: Record<string, string | undefined>) {
  const acc = credencialDa(brand, env);
  if (!acc) throw new Error(`sem credenciais IG pra brand ${brand.slug}`);
  if (acc.origem === "ambiente") {
    // bloco 2.2: o fallback deixa de ser silencioso. Nunca o token, só o fato.
    console.info(`[publish] ${brand.slug}: credencial do ambiente (META_${brand.slug.toUpperCase()}_*), nao do banco`);
  }
  return { igUserId: acc.igUserId, token: acc.token };
}

export async function publishPost(
  postId: string,
  deps: Deps = realDeps
): Promise<{ ok: true; url: string | null } | { ok: false; error: string }> {
  const post = await deps.getPost(postId);
  if (!post) return { ok: false, error: "post_not_found" };
  if (post.status !== "approved") return { ok: false, error: "not_approved" };
  // B17: se o post ja saiu (link registrado), nao publica de novo: so corrige o estado
  if (post.external_url) {
    await deps.setPostStatus(postId, "published", {});
    return { ok: true, url: post.external_url };
  }
  const brand = await deps.getBrandById(post.brand_id);
  if (!brand) return { ok: false, error: "brand_not_found" };
  try {
    const acc = resolveAccount(brand, deps.env);
    const caption = formatCaption(post.legenda, post.hashtags);
    let mediaId: string;
    let permalink: string | null;
    if (post.tipo === "reel") {
      ({ mediaId, permalink } = await publishReelPost(acc, post.media[0], caption));
    } else if (post.tipo === "story") {
      ({ mediaId, permalink } = await publishStoryPost(acc, post.media[0]));
    } else {
      ({ mediaId, permalink } = await deps.publishImages(acc, post.media, caption));
    }
    await deps.logPublish(postId, "ig", "published", mediaId, null);
    await deps.setPostStatus(postId, "published", { external_url: permalink });
    // O post JÁ SAIU. Daqui para baixo nada pode derrubar a publicação: o
    // carimbo da credencial é contabilidade, e falhar nele não desfaz um post
    // que está no ar. Sem este `catch` próprio, um erro aqui cairia no `catch`
    // de fora e marcaria como `failed` um post publicado.
    await carimbar(() => deps.marcarIgConferido(brand.id), post.brand_id);
    // O eco no Facebook vem DEPOIS do post estar publicado e carimbado, e
    // nunca muda o que esta funcao devolve. Ver `publicar-facebook.ts`: a
    // Pagina e um ganho, nao uma condicao.
    await carimbar(async () => {
      const fb = await deps.ecoarNoFacebook(brand, { tipo: post.tipo, media: post.media, caption });
      if (fb.ok) {
        await deps.logPublish(postId, "fb", "published", fb.postId, null);
      } else if (fb.motivo !== "desligado") {
        await deps.logPublish(postId, "fb", "skipped", null, fb.motivo);
      }
    }, post.brand_id);
    return { ok: true, url: permalink };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (e: any) {
    const error = e?.message ?? String(e);
    await deps.logPublish(postId, "ig", "failed", null, error);
    await deps.setPostStatus(postId, "failed", { erro: error });
    // Só a recusa de token mancha a marca. Qualquer outra falha é do post, e
    // a marca segue publicando o próximo.
    if (ehTokenRecusado(error)) {
      await carimbar(() => deps.marcarIgRecusado(brand.id), post.brand_id);
    }
    // Post que falha vira uma linha `failed` no banco e mais nada. O mais
    // antigo esperou quatro meses assim, porque ninguém consulta o banco para
    // saber se a publicação deu certo. Avisar é o que transforma a falha em
    // algo que alguém decide: republicar, corrigir ou devolver para rascunho.
    await carimbar(
      () =>
        deps.notificar({
          tipo: "acao",
          titulo: `Post de ${brand.nome ?? brand.slug} não publicou`,
          detalhe: error.slice(0, 300),
          href: `/posts/${postId}`,
        }),
      post.brand_id
    );
    return { ok: false, error };
  }
}

/** o carimbo da credencial nunca muda o destino do post: no pior caso, só avisa */
async function carimbar(fn: () => Promise<void>, brandId: string) {
  try {
    await fn();
  } catch (e) {
    console.error(`[publish] nao consegui carimbar a credencial da marca ${brandId}:`, e);
  }
}
