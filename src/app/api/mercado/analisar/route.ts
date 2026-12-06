import { NextResponse, type NextRequest } from "next/server";
import { getLogtoContext } from "@logto/next/server-actions";
import { logtoConfig } from "@/lib/logto";
import { analisarMercado } from "@/server/mercado";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// o modelo escreve dez concorrentes com pontos fortes e fracos, e depois ainda
// testamos cada domínio: passa fácil dos 60s padrão
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) return NextResponse.json({ error: "não autenticado" }, { status: 401 });

  const { brandId } = (await req.json()) as { brandId?: string };
  if (!brandId) return NextResponse.json({ error: "marca não informada" }, { status: 400 });

  const r = await analisarMercado(brandId);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 502 });
  return NextResponse.json({ analise: r.analise });
}
