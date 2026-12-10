import { NextResponse, type NextRequest } from "next/server";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";
import { saveRemoteMedia } from "@/server/media";
import { gerarPelaAssinatura } from "@/server/higgsfield-assinatura";
import { MODELO_IMAGEM_PADRAO } from "@/server/imagem";
import { logUsage } from "@/server/usage";
import { iaPausadaPara } from "@/server/ia-guarda";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  // D35: a 100% do teto mensal a geracao de imagem e pausada
  {
    const { getSettings } = await import("@/server/settings");
    const { usageReport } = await import("@/server/usage");
    const teto = Number((await getSettings())["consumo.teto"]) > 0 ? Number((await getSettings())["consumo.teto"]) : 60;
    const rep = await usageReport(30, null);
    if (rep.totals.cost >= teto) return NextResponse.json({ error: `teto mensal de US$ ${teto} atingido: a geração de imagem está pausada. Aumente o teto em Consumo ou aguarde o próximo mês.`, codigo: "teto_atingido" }, { status: 402 });
  }
  if (!isAuthenticated) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    prompt?: string;
    brand_id?: string;
    aspect_ratio?: string;
    model?: string;
  };
  const prompt = body.prompt?.trim();
  if (!prompt) return NextResponse.json({ error: "descreva a imagem" }, { status: 400 });
  const pausada = await iaPausadaPara(body.brand_id);
  if (pausada) return NextResponse.json({ error: pausada }, { status: 409 });

  // Assinatura Higgsfield, caminho único (ver cabeçalho de imagem.ts).
  const r = await gerarPelaAssinatura(body.model || MODELO_IMAGEM_PADRAO, {
    prompt,
    aspect_ratio: body.aspect_ratio || "1:1",
  });
  if (!r.ok) {
    // 401 quando é credencial, para o cliente distinguir de falha do modelo
    return NextResponse.json({ error: r.erro }, { status: r.precisaLogin ? 401 : 502 });
  }

  const url = await saveRemoteMedia(r.urls[0], body.brand_id || null, "higgsfield");
  // créditos ficam zerados: a API não devolve custo confiável, mas a contagem por marca vale
  await logUsage({ persona: null, tipo: "imagem", model: body.model || MODELO_IMAGEM_PADRAO, brand_id: body.brand_id || null });
  return NextResponse.json({ url });
}
