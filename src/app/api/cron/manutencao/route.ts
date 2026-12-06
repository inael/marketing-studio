import { NextResponse, type NextRequest } from "next/server";
import { conciliarEstado, limparMidiaOrfa } from "@/server/manutencao";
import { renovarTokensVencendo } from "@/server/token";
import { atualizarFotosDasMarcas } from "@/server/avatars";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

// B36 + B49: manutencao diaria. Protegida por CRON_SECRET.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const conc = await conciliarEstado();
  const orf = await limparMidiaOrfa();
  const tok = await renovarTokensVencendo();
  // a foto de perfil do IG é uma URL assinada que expira: renovar aqui todo dia
  // é o que impede o avatar das marcas de quebrar sozinho com o tempo.
  const avatares = await atualizarFotosDasMarcas();
  return NextResponse.json({ ...conc, ...orf, tokens: tok, avatares });
}
