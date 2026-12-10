import { NextResponse, type NextRequest } from "next/server";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";
import { saveRemoteMedia } from "@/server/media";
import { gerarPelaAssinatura, MODELO_VIDEO_PADRAO } from "@/server/higgsfield-assinatura";
import { logUsage } from "@/server/usage";
import { iaPausadaPara } from "@/server/ia-guarda";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300; // vídeo demora mais que imagem

export async function POST(req: NextRequest) {
  const { isAuthenticated } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    image_url?: string;
    prompt?: string;
    brand_id?: string;
    duration?: number;
    model?: string;
  };
  if (!body.image_url) {
    return NextResponse.json({ error: "escolha uma imagem base" }, { status: 400 });
  }
  const prompt = body.prompt?.trim();
  if (!prompt) return NextResponse.json({ error: "descreva o movimento" }, { status: 400 });
  const pausada = await iaPausadaPara(body.brand_id);
  if (pausada) return NextResponse.json({ error: pausada }, { status: 409 });

  // Assinatura Higgsfield, caminho único (ver cabeçalho de imagem.ts).
  const r = await gerarPelaAssinatura(
    body.model || MODELO_VIDEO_PADRAO,
    { image_url: body.image_url, prompt, duration: body.duration || 5 },
    { tipo: "videos", timeoutMs: 280_000 }
  );
  if (!r.ok) {
    return NextResponse.json({ error: r.erro }, { status: r.precisaLogin ? 401 : 502 });
  }

  const url = await saveRemoteMedia(r.urls[0], body.brand_id || null, "higgsfield-video");
  await logUsage({ persona: null, tipo: "video", model: body.model || MODELO_VIDEO_PADRAO, brand_id: body.brand_id || null });
  return NextResponse.json({ url });
}
