import { sql } from "./db";
import { uploadPublic } from "./r2";

export type MediaAsset = {
  id: string;
  brand_id: string | null;
  tipo: string | null;
  url: string;
  origem: string | null;
  created_at: string;
  // B05/B50: chave no armazenamento e estado do envio (opcionais: dados antigos nao tem)
  key?: string | null;
  status?: string | null;
};

export async function listMedia(brandId?: string): Promise<MediaAsset[]> {
  return brandId
    ? sql<MediaAsset[]>`select * from media_assets where brand_id = ${brandId} order by created_at desc limit 300`
    : sql<MediaAsset[]>`select * from media_assets order by created_at desc limit 300`;
}

export async function addMedia(i: {
  brand_id: string | null;
  url: string;
  tipo?: string;
  origem?: string;
}): Promise<void> {
  await sql`insert into media_assets (brand_id, url, tipo, origem)
    values (${i.brand_id}, ${i.url}, ${i.tipo ?? "image"}, ${i.origem ?? "upload"})`;
}

export async function deleteMedia(id: string): Promise<void> {
  await sql`delete from media_assets where id = ${id}`;
}

/** baixa uma URL remota (imagem/vídeo), sobe pro R2 e registra na biblioteca */
export async function saveRemoteMedia(
  remoteUrl: string,
  brandId: string | null,
  origem: string
): Promise<string> {
  const res = await fetch(remoteUrl);
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get("content-type") || "application/octet-stream";
  const isVideo = ct.startsWith("video");
  const ext = isVideo ? "mp4" : ct.includes("png") ? "png" : "jpg";
  const key = `posts/${origem}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const url = await uploadPublic(buf, key, ct);
  await addMedia({ brand_id: brandId, url, tipo: isVideo ? "video" : "image", origem });
  return url;
}

/**
 * Fixa a foto de perfil do Instagram no R2.
 *
 * `profile_picture_url` do Graph é uma URL assinada do CDN da Meta e expira em
 * poucos dias — guardá-la crua no banco fazia o avatar quebrar sozinho depois
 * de um tempo. Aqui a imagem é copiada pro nosso bucket e o que vai pro banco é
 * uma URL permanente. Não entra na Biblioteca (não é mídia de post).
 *
 * Devolve `{ url }` no sucesso e `{ erro }` na falha. O motivo importa: quando
 * a cópia falha em silêncio, quem chamou acaba salvando a URL do CDN como se
 * fosse boa e o avatar quebra sozinho semanas depois, sem deixar rastro. Foi o
 * que aconteceu com as oito marcas: todas ficaram com a mesma URL assinada,
 * vencida em 19/08/2026, e a lista de marcas exibia ícone de imagem quebrada.
 */
export async function cacheAvatar(
  remoteUrl: string,
  brandId: string
): Promise<{ url: string; erro?: undefined } | { url?: undefined; erro: string }> {
  try {
    const res = await fetch(remoteUrl);
    if (!res.ok) return { erro: `o CDN da Meta respondeu ${res.status}` };
    const buf = Buffer.from(await res.arrayBuffer());
    const ct = res.headers.get("content-type") || "image/jpeg";
    if (!ct.startsWith("image/")) return { erro: `o CDN devolveu ${ct}, não imagem` };
    const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
    // chave nova a cada atualização: evita servir a foto antiga por cache de CDN
    const key = `avatars/${brandId}-${Date.now()}.${ext}`;
    return { url: await uploadPublic(buf, key, ct) };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "falha ao copiar pro R2" };
  }
}
