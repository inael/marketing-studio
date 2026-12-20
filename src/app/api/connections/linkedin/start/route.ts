import { NextResponse, type NextRequest } from "next/server";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Community Management API: postar na Página de empresa (organization)
const SCOPES = "openid profile w_organization_social rw_organization_admin";

export async function GET(req: NextRequest) {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) return NextResponse.redirect(new URL("/logto/sign-in", req.url));

  const clientId = process.env.LINKEDIN_OAUTH_CLIENT_ID;
  if (!clientId) return NextResponse.json({ error: "LINKEDIN_OAUTH_CLIENT_ID não configurado" }, { status: 500 });

  // Os dois escopos abaixo so existem num app com a Community Management API
  // aprovada. Sem ela o LinkedIn recusa o dialogo, e o usuario ve um erro cru
  // ("redirect_uri does not match" no app errado, ou "unauthorized_scope_error"
  // no app certo). Enquanto a aprovacao nao sai, explicamos aqui em vez de
  // mandar a pessoa para a tela de erro deles.
  if (process.env.LINKEDIN_COMMUNITY_API_APROVADA !== "on") {
    return NextResponse.json(
      {
        error: "LinkedIn ainda não liberado",
        motivo:
          "Publicar em Página de empresa exige a Community Management API, que o LinkedIn só " +
          "concede a um app sem nenhum outro produto. O app dedicado (IT Booster Pages) já existe " +
          "e já tem esta URL de retorno registrada, mas o formulário de acesso ainda não foi enviado.",
        falta: [
          "Enviar o formulário de acesso do LinkedIn (razão social e endereço registrados)",
          "Trocar LINKEDIN_OAUTH_CLIENT_ID e LINKEDIN_OAUTH_CLIENT_SECRET pelos do app dedicado",
          "Definir LINKEDIN_COMMUNITY_API_APROVADA=on para liberar este botão",
        ],
      },
      { status: 409 },
    );
  }

  const slug = req.nextUrl.searchParams.get("brand") ?? "";
  const base = process.env.LOGTO_BASE_URL ?? req.nextUrl.origin;
  const redirect = `${base}/api/connections/linkedin/callback`;

  const url =
    `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=${clientId}` +
    `&redirect_uri=${encodeURIComponent(redirect)}` +
    `&state=${encodeURIComponent(slug)}` +
    `&scope=${encodeURIComponent(SCOPES)}`;

  return NextResponse.redirect(url);
}
