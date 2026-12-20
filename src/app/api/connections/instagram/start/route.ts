import { NextResponse, type NextRequest } from "next/server";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// O que o estúdio pede à Meta na hora de conectar uma marca.
//
// `pages_manage_posts` entrou em 20/12/2026, e a forma como a falta dela
// apareceu merece registro, porque é uma armadilha que volta.
//
// A publicação no Facebook foi ligada nesse dia. Sete marcas publicaram na
// Página sem problema e a `recapitule` deu 403. O token dela tinha 35
// escopos; o das outras, 51. A diferença não era da Página nem da conta: os
// tokens das sete vinham de autorizações antigas, feitas quando o app pedia
// mais coisas, e carregavam `pages_manage_posts` por herança. Esta lista já
// não pedia.
//
// Reconectar a `recapitule` então PIOROU o token dela, trocando um antigo
// amplo por um novo exato. E o mesmo teria acontecido com as outras sete na
// primeira vez que alguém as reconectasse: a publicação no Facebook pararia
// marca a marca, sem relação visível com o que foi mexido.
//
// A regra que fica: o escopo pedido aqui é a única fonte do que o estúdio
// pode fazer. Funcionalidade nova que depende de permissão nova entra nesta
// lista no mesmo commit, nunca confiando no que o token já traz.
const SCOPES = [
  "instagram_basic",
  "instagram_content_publish",
  "pages_show_list",
  "pages_read_engagement",
  // publicar no feed da Página; ver `publicar-facebook.ts`
  "pages_manage_posts",
  "business_management",
].join(",");

export async function GET(req: NextRequest) {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) return NextResponse.redirect(new URL("/logto/sign-in", req.url));

  const appId = process.env.META_OAUTH_APP_ID;
  if (!appId) return NextResponse.json({ error: "META_OAUTH_APP_ID não configurado" }, { status: 500 });

  const slug = req.nextUrl.searchParams.get("brand") ?? "";
  const base = process.env.LOGTO_BASE_URL ?? req.nextUrl.origin;
  const redirect = `${base}/api/connections/instagram/callback`;

  const url =
    `https://www.facebook.com/v21.0/dialog/oauth?client_id=${appId}` +
    `&redirect_uri=${encodeURIComponent(redirect)}` +
    `&state=${encodeURIComponent(slug)}` +
    `&scope=${encodeURIComponent(SCOPES)}` +
    `&response_type=code`;

  return NextResponse.redirect(url);
}
