import { NextResponse, type NextRequest } from "next/server";
import { conciliarEstado, limparMidiaOrfa } from "@/server/manutencao";
import { renovarTokensVencendo } from "@/server/token";
import { conferirCredenciais } from "@/server/credencial-ig";
import { atualizarFotosDasMarcas } from "@/server/avatars";
import { estudarSitesPendentes } from "@/server/dossie";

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
  // Depois de renovar, e não antes: a renovação troca o token, e conferir o
  // token velho diria pouco. Nesta ordem a conferência valida o que ficou.
  const credenciais = await conferirCredenciais();
  // a foto de perfil do IG é uma URL assinada que expira: renovar aqui todo dia
  // é o que impede o avatar das marcas de quebrar sozinho com o tempo.
  const avatares = await atualizarFotosDasMarcas();
  // marca com site e sem dossiê é marca que não consegue produzir nada: ler o
  // site aqui é o que impede uma marca de ficar parada esperando um clique
  const dossies = await estudarSitesPendentes();
  return NextResponse.json({ ...conc, ...orf, tokens: tok, credenciais, avatares, dossies });
}
