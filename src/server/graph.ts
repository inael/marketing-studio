const GRAPH = "https://graph.facebook.com/v21.0";
export type IgAccount = { igUserId: string; token: string };

async function graphCall(token: string, method: "GET" | "POST", path: string, params: Record<string, string>) {
  const usp = new URLSearchParams({ ...params, access_token: token });
  const url = method === "GET" ? `${GRAPH}/${path}?${usp}` : `${GRAPH}/${path}`;
  const res = await fetch(url, method === "GET" ? {} : { method: "POST", body: usp });
  if (!res.ok) throw new Error(`Graph API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/**
 * A conta responde com este token? (varredura de credencial)
 *
 * É a chamada mais barata que prova as duas coisas de uma vez: que o token
 * vale e que ele dá acesso àquela conta. Pedir `username` e não só `id` é de
 * propósito: um token válido de OUTRA conta responderia o id que a URL já
 * pedia, e a resposta pareceria certa.
 */
export async function conferirConta(acc: IgAccount): Promise<{ username?: string }> {
  return graphCall(acc.token, "GET", acc.igUserId, { fields: "id,username" });
}

async function waitReady(token: string, containerId: string, attempts = 30, sleepMs = 3000) {
  for (let i = 0; i < attempts; i++) {
    const s = await graphCall(token, "GET", containerId, { fields: "status_code" });
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR") throw new Error(`container ERROR: ${JSON.stringify(s)}`);
    await new Promise((r) => setTimeout(r, sleepMs));
  }
  throw new Error(`container ${containerId} nao ficou pronto`);
}

async function publishSingle(acc: IgAccount, imageUrl: string, caption: string) {
  const c = await graphCall(acc.token, "POST", `${acc.igUserId}/media`, { image_url: imageUrl, caption });
  await waitReady(acc.token, c.id, 20);
  const r = await graphCall(acc.token, "POST", `${acc.igUserId}/media_publish`, { creation_id: c.id });
  return r.id as string;
}

async function publishCarousel(acc: IgAccount, imageUrls: string[], caption: string) {
  const children: string[] = [];
  for (const u of imageUrls) {
    const c = await graphCall(acc.token, "POST", `${acc.igUserId}/media`, { image_url: u, is_carousel_item: "true" });
    children.push(c.id);
  }
  // B13: o pai so pode ser criado depois que cada slide estiver pronto
  for (const id of children) await waitReady(acc.token, id, 20);
  const parent = await graphCall(acc.token, "POST", `${acc.igUserId}/media`, {
    media_type: "CAROUSEL", children: children.join(","), caption,
  });
  await waitReady(acc.token, parent.id, 30);
  const r = await graphCall(acc.token, "POST", `${acc.igUserId}/media_publish`, { creation_id: parent.id });
  return r.id as string;
}

export async function publishImages(acc: IgAccount, imageUrls: string[], caption: string) {
  if (imageUrls.length === 0) throw new Error("nenhuma imagem");
  const mediaId = imageUrls.length === 1
    ? await publishSingle(acc, imageUrls[0], caption)
    : await publishCarousel(acc, imageUrls, caption);
  let permalink: string | null = null;
  try {
    const info = await graphCall(acc.token, "GET", mediaId, { fields: "permalink" });
    permalink = info.permalink ?? null;
  } catch { /* best-effort */ }
  return { mediaId, permalink };
}

// Vídeo processa mais devagar que imagem -> polling mais generoso.
async function publishReel(acc: IgAccount, videoUrl: string, caption: string) {
  const c = await graphCall(acc.token, "POST", `${acc.igUserId}/media`, {
    media_type: "REELS", video_url: videoUrl, caption, share_to_feed: "true",
  });
  await waitReady(acc.token, c.id, 45, 4000);
  const r = await graphCall(acc.token, "POST", `${acc.igUserId}/media_publish`, { creation_id: c.id });
  return r.id as string;
}

async function publishStorySingle(acc: IgAccount, url: string) {
  const isVideo = /\.mp4(\?|$)/i.test(url);
  const params: Record<string, string> = { media_type: "STORIES" };
  if (isVideo) params.video_url = url;
  else params.image_url = url;
  const c = await graphCall(acc.token, "POST", `${acc.igUserId}/media`, params);
  await waitReady(acc.token, c.id, 45, 4000);
  const r = await graphCall(acc.token, "POST", `${acc.igUserId}/media_publish`, { creation_id: c.id });
  return r.id as string;
}

export async function publishReelPost(acc: IgAccount, videoUrl: string, caption: string) {
  if (!videoUrl) throw new Error("reel precisa de um vídeo");
  const mediaId = await publishReel(acc, videoUrl, caption);
  let permalink: string | null = null;
  try {
    const info = await graphCall(acc.token, "GET", mediaId, { fields: "permalink" });
    permalink = info.permalink ?? null;
  } catch { /* best-effort */ }
  return { mediaId, permalink };
}

export async function publishStoryPost(acc: IgAccount, url: string) {
  if (!url) throw new Error("story precisa de uma mídia");
  const mediaId = await publishStorySingle(acc, url);
  return { mediaId, permalink: null as string | null };
}

// ─────────────────────────── Facebook ───────────────────────────
//
// A Página do Facebook de cada marca já estava conectada à conta do Instagram
// e o token guardado já era de Página: `GET /me` com ele devolve a própria
// Página. Faltava só usar. Publicar no Facebook o mesmo post que vai para o
// Instagram dobra a presença das marcas sem produzir pauta nova.
//
// É uma API mais simples que a do Instagram, e isso tem um motivo: não existe
// o container de duas etapas. A foto sobe e sai no mesmo POST. Em troca, o
// carrossel precisa de dois passos, porque a Graph não tem um endpoint de
// álbum: sobem-se fotos não publicadas e o post do feed as referencia.

export type FbPage = { pageId: string; token: string };

/**
 * Qual Página este token representa?
 *
 * Reserva para a marca que ainda não tem `fb_page_id` gravado. Um token de
 * Página responde a própria Página em `/me`; um token de usuário responderia
 * a pessoa, e por isso `category` vem junto: Página tem categoria, pessoa não.
 * Na dúvida a resposta é não, porque publicar no perfil pessoal de alguém por
 * engano é bem pior do que não publicar.
 */
export async function paginaDoToken(token: string): Promise<{ id: string; name: string } | null> {
  try {
    const r = await graphCall(token, "GET", "me", { fields: "id,name,category" });
    if (!r?.id || !r?.category) return null;
    return { id: r.id as string, name: (r.name as string) ?? "" };
  } catch {
    return null;
  }
}

async function fbFotoNaoPublicada(p: FbPage, imageUrl: string): Promise<string> {
  const r = await graphCall(p.token, "POST", `${p.pageId}/photos`, {
    url: imageUrl,
    published: "false",
  });
  return r.id as string;
}

/**
 * Publica no feed da Página: uma foto sai direto, várias viram um post só.
 *
 * Devolve o id do post e o link, quando a Graph o entrega. O link é
 * best-effort pelo mesmo motivo do Instagram: é informação de conveniência
 * para a tela de histórico, e falhar em obtê-lo não desfaz uma publicação
 * que já está no ar.
 */
export async function publishFacebookPhotos(
  p: FbPage,
  imageUrls: string[],
  caption: string,
): Promise<{ postId: string; permalink: string | null }> {
  const urls = imageUrls.filter(Boolean);
  if (urls.length === 0) throw new Error("post do Facebook precisa de pelo menos uma imagem");

  let postId: string;
  if (urls.length === 1) {
    const r = await graphCall(p.token, "POST", `${p.pageId}/photos`, {
      url: urls[0],
      caption,
      published: "true",
    });
    // `post_id` é o post do feed; `id` sozinho é a foto. Para o link servir de
    // alguma coisa é o post que interessa.
    postId = (r.post_id ?? r.id) as string;
  } else {
    const ids: string[] = [];
    for (const u of urls) ids.push(await fbFotoNaoPublicada(p, u));
    const attached: Record<string, string> = { message: caption };
    ids.forEach((id, i) => {
      attached[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id });
    });
    const r = await graphCall(p.token, "POST", `${p.pageId}/feed`, attached);
    postId = r.id as string;
  }

  let permalink: string | null = null;
  try {
    const info = await graphCall(p.token, "GET", postId, { fields: "permalink_url" });
    permalink = info.permalink_url ?? null;
  } catch {
    /* best-effort */
  }
  return { postId, permalink };
}
