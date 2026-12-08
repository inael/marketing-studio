import { NextResponse, type NextRequest } from "next/server";
import { respostaErro } from "@/lib/erro";
import { getLogtoContext } from "@/lib/auth-dev";
import { logtoConfig } from "@/lib/logto";
import { getBrandById } from "@/server/brands";
import { chaveDaMidia, mimeAceito, registrarEnvio, marcarPronta, marcarFalhou } from "@/server/media-presign";
import { uploadPublic } from "@/server/r2";
import { urlPublicaDe } from "@/server/r2-multipart";
import { validarPorRede, type Rede } from "@/server/midia-regras";
import { checarLimite } from "@/lib/limite";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Limite do envio pelo servidor: o Vercel recusa corpo acima de ~4,5 MB, então a imagem sobe por aqui
// só quando cabe. Acima disso, o navegador envia direto ao R2 (precisa do CORS do bucket).
export const TAMANHO_MAX_SERVIDOR = 4 * 1024 * 1024;

// Envio de imagem pelo servidor: o arquivo passa por aqui e segue ao R2 pelo SDK.
// Não depende de CORS no navegador. Valida as regras da rede antes de gravar no bucket.
export async function POST(req: NextRequest) {
  const { isAuthenticated, claims } = await getLogtoContext(logtoConfig);
  if (!isAuthenticated) return respostaErro(401, "nao_autenticado", "unauthenticated");
  const lim = checarLimite(`servidor:${claims?.sub ?? "anon"}`, 30, 60000);
  if (!lim.ok) return NextResponse.json({ error: `muitos envios seguidos: tente em ${lim.esperarS}s` }, { status: 429 });

  const form = await req.formData().catch(() => null);
  if (!form) return respostaErro(400, "dados_ausentes", "envio sem arquivo");
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) return respostaErro(400, "dados_ausentes", "envio sem arquivo");

  const mime = arquivo.type;
  if (!mimeAceito(mime)) return respostaErro(415, "formato_invalido", "formato não aceito");
  if (arquivo.size <= 0 || arquivo.size > TAMANHO_MAX_SERVIDOR) {
    return respostaErro(413, "arquivo_grande", "imagem acima de 4MB: envie pelo caminho direto");
  }

  const marca = await getBrandById(String(form.get("brandId") ?? ""));
  if (!marca) return respostaErro(400, "marca_invalida", "marca inválida");

  // B06: regras da rede conferidas antes de gravar: nada fora das regras chega ao bucket
  const largura = Number(form.get("largura"));
  const altura = Number(form.get("altura"));
  const rede = (String(form.get("rede") ?? "instagram_feed") as Rede);
  const problemas = validarPorRede(
    { tipo: "image", largura: largura || undefined, altura: altura || undefined },
    rede,
  );
  if (problemas.length > 0) {
    return NextResponse.json({ error: "mídia fora das regras", problemas }, { status: 422 });
  }

  const key = chaveDaMidia(marca.slug, arquivo.name);
  const url = urlPublicaDe(key);
  const id = await registrarEnvio({ brand_id: marca.id, key, mime, size: arquivo.size, url });
  try {
    const corpo = new Uint8Array(await arquivo.arrayBuffer());
    await uploadPublic(corpo, key, mime);
    await marcarPronta(id);
    return NextResponse.json({ ok: true, id, key, url });
  } catch (e) {
    await marcarFalhou(id);
    return respostaErro(500, "falha_interna", e instanceof Error ? e.message : "falha ao enviar");
  }
}
