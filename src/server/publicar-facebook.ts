// O eco do post no Facebook, depois que ele já saiu no Instagram.
//
// POR QUE EXISTE
//
// As dez Páginas do Facebook das marcas já estavam criadas, conectadas às
// contas do Instagram e dentro do portfólio It Booster Global. A permissão
// `pages_manage_posts` já estava ativa no app. O token que cada marca guarda
// já é um token de Página. Faltava apenas chamar: o estúdio produzia pauta,
// arte e legenda, publicava num lugar só, e a Página ficava parada.
//
// Então este módulo não traz capacidade nova, traz uso de capacidade que já
// estava paga. É o motivo de ele ser pequeno.
//
// DUAS REGRAS QUE NÃO PODEM SER QUEBRADAS
//
// 1. O Facebook nunca derruba o Instagram. Quando este módulo é chamado, o
//    post JÁ ESTÁ NO AR no Instagram. Qualquer erro aqui é registrado e
//    engolido: marcar o post como `failed` porque o eco falhou seria mentir
//    sobre um post publicado, e pior, convidaria alguém a republicá-lo.
// 2. Só feed de imagem. Reel e story têm fluxo próprio no Facebook, com outro
//    endpoint e outras regras de formato. Mandar um story para `/photos`
//    publicaria um vertical cortado no feed, que é pior do que não publicar.

import { sql } from "./db";
import { paginaDoToken, publishFacebookPhotos } from "./graph";
import { getSettings } from "./settings";

/** a chave que liga o eco; ausente ou diferente de "on" não publica nada */
export const CHAVE_FACEBOOK = "facebook_publicar";

export type MarcaFb = {
  id: string;
  slug: string;
  ig_token?: string | null;
  fb_page_id?: string | null;
};

export type ResultadoFb =
  | { ok: true; postId: string; permalink: string | null }
  | { ok: false; motivo: string };

/**
 * Descobre a Página da marca e grava, para a próxima publicação não precisar
 * perguntar de novo.
 *
 * Gravar aqui e não numa migration de dados é de propósito: a Página pode
 * mudar (marca reconectada, Página trocada), e um valor que se corrige sozinho
 * na primeira publicação envelhece melhor do que um preenchido uma vez.
 */
async function paginaDaMarca(marca: MarcaFb): Promise<string | null> {
  if (marca.fb_page_id) return marca.fb_page_id;
  if (!marca.ig_token) return null;
  const p = await paginaDoToken(marca.ig_token);
  if (!p) return null;
  await sql`update brands set fb_page_id = ${p.id} where id = ${marca.id}`;
  return p.id;
}

/**
 * Publica o mesmo conteúdo na Página da marca.
 *
 * Nunca lança: todo caminho de saída é um `ResultadoFb`, porque quem chama
 * está no meio de uma publicação bem-sucedida e não tem o que fazer com uma
 * exceção além de ignorá-la.
 */
export async function ecoarNoFacebook(
  marca: MarcaFb,
  entrada: { tipo: string; media: string[]; caption: string },
  deps: {
    getSettings: typeof getSettings;
    publishFacebookPhotos: typeof publishFacebookPhotos;
  } = { getSettings, publishFacebookPhotos },
): Promise<ResultadoFb> {
  try {
    const settings = await deps.getSettings();
    if (settings[CHAVE_FACEBOOK] !== "on") return { ok: false, motivo: "desligado" };

    if (entrada.tipo === "reel" || entrada.tipo === "story") {
      return { ok: false, motivo: `tipo ${entrada.tipo} nao vai para o feed do Facebook` };
    }
    const imagens = (entrada.media ?? []).filter(Boolean);
    if (imagens.length === 0) return { ok: false, motivo: "post sem imagem" };

    const pageId = await paginaDaMarca(marca);
    if (!pageId) return { ok: false, motivo: "marca sem Pagina do Facebook" };
    if (!marca.ig_token) return { ok: false, motivo: "marca sem token" };

    const r = await deps.publishFacebookPhotos(
      { pageId, token: marca.ig_token },
      imagens,
      entrada.caption,
    );
    return { ok: true, postId: r.postId, permalink: r.permalink };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (e: any) {
    return { ok: false, motivo: e?.message ?? String(e) };
  }
}
