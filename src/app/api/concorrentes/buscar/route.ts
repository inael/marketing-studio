import { NextResponse, type NextRequest } from "next/server";
import { getLogtoContext } from "@logto/next/server-actions";
import { logtoConfig } from "@/lib/logto";
import { getBrand } from "@/server/brands";
import { tokenParaLeitura } from "@/server/planner";
import { usernameInstagram } from "@/lib/instagram";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GRAPH = "https://graph.facebook.com/v21.0";

/**
 * Confere um concorrente antes de salvar.
 *
 * O Graph não tem busca por prefixo — `business_discovery` só responde pelo
 * username exato, e só para contas Business ou Creator. Serve ao que importa:
 * provar que o perfil existe e mostrar foto, nome e seguidores para a pessoa
 * reconhecer quem é antes de adicionar, em vez de salvar um handle errado e só
 * descobrir dias depois, quando a sugestão vier vazia.
 */
export async function POST(req: NextRequest) {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) return NextResponse.json({ error: "não autenticado" }, { status: 401 });

  const { brandId, termo } = (await req.json()) as { brandId?: string; termo?: string };
  const username = usernameInstagram(termo ?? "");
  if (!username) {
    return NextResponse.json({ error: "Não reconheci um perfil aí. Vale @nome, o nome ou o link." }, { status: 400 });
  }

  const brand = brandId ? await getBrand(brandId) : null;
  const acc = brand ? tokenParaLeitura(brand) : null;
  if (!acc) {
    // sem conta conectada dá pra adicionar assim mesmo; só não dá pra conferir
    return NextResponse.json({ username, semConta: true });
  }

  const fields = `business_discovery.username(${username}){username,name,profile_picture_url,followers_count,media_count,biography}`;
  try {
    const r = await fetch(`${GRAPH}/${acc.igUserId}?fields=${encodeURIComponent(fields)}&access_token=${acc.token}`);
    const d = (await r.json()) as {
      business_discovery?: {
        username: string;
        name?: string;
        profile_picture_url?: string;
        followers_count?: number;
        media_count?: number;
        biography?: string;
      };
      error?: { message?: string; code?: number };
    };

    const p = d.business_discovery;
    if (!p) {
      const msg = d.error?.message ?? "";
      // o Graph devolve "Invalid user id" tanto para perfil inexistente quanto
      // para conta pessoal; dizer os dois é mais honesto que chutar um.
      const amigavel = /invalid user id/i.test(msg)
        ? `@${username} não foi encontrado, ou é uma conta pessoal (o Instagram só deixa consultar perfis Comercial e Criador de conteúdo).`
        : msg || "não consegui consultar agora";
      return NextResponse.json({ error: amigavel, username }, { status: 404 });
    }

    return NextResponse.json({
      username: p.username,
      nome: p.name ?? null,
      picture: p.profile_picture_url ?? null,
      seguidores: p.followers_count ?? null,
      posts: p.media_count ?? null,
      bio: p.biography ?? null,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "falha ao consultar", username },
      { status: 502 }
    );
  }
}
