// Geração de imagem pelo mesmo proxy que o estúdio já usa para texto.
//
// Por que isto existe: a arte dependia da chave de API da Higgsfield, cuja
// carteira é separada do plano do app web. Com a carteira zerada, nenhuma
// imagem saía, e recarregá-la seria pagar duas vezes pelo mesmo serviço, já
// que a assinatura do site já está paga e não abastece aquela chave.
//
// O proxy de texto (LiteLLM) expõe modelos de imagem pela rota padrão
// `/images/generations`, com a credencial que já funciona. Medido em
// 08/12/2026: `openrouter/google/gemini-2.5-flash-image` e
// `openrouter/google/gemini-nano-banana-2.1` responderam 200 com imagem.
//
// A Higgsfield continua disponível como alternativa para quem tiver saldo
// nela; o que muda é que ela deixa de ser o único caminho.

import { getAiConfig, getSettings } from "./settings";
import { uploadPublic } from "./r2";

export const MODELO_IMAGEM_PADRAO = "openrouter/google/gemini-2.5-flash-image";

export type ResultadoImagem = { ok: true; url: string } | { ok: false; erro: string };

type RespostaImagem = {
  data?: { b64_json?: string; url?: string; revised_prompt?: string }[];
  error?: { message?: string };
};

/** 1:1 para post quadrado, 9:16 para reel e story */
export type Formato = "quadrado" | "vertical";

const TAMANHO: Record<Formato, string> = {
  quadrado: "1024x1024",
  vertical: "1024x1792",
};

/**
 * Gera a imagem e guarda a cópia no R2.
 *
 * A cópia no R2 não é opcional: a URL que o provedor devolve é temporária, e
 * foi exatamente assim que as fotos das marcas morreram antes, salvas como
 * link assinado que expirou semanas depois. O que vai para o banco é sempre o
 * endereço da cópia.
 */
export async function gerarImagem(
  prompt: string,
  brandId: string,
  formato: Formato = "quadrado"
): Promise<ResultadoImagem> {
  const texto = prompt.trim();
  if (!texto) return { ok: false, erro: "sem prompt para gerar a imagem" };

  const s = await getSettings();
  const cfg = await getAiConfig(s);
  if (!cfg) return { ok: false, erro: "IA não configurada: preencha o provedor em Config" };

  const modelo = s.imagem_modelo || MODELO_IMAGEM_PADRAO;

  let resp: Response;
  try {
    resp = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/images/generations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model: modelo, prompt: texto, n: 1, size: TAMANHO[formato] }),
    });
  } catch (e) {
    return { ok: false, erro: `não consegui falar com o provedor: ${(e as Error).message}` };
  }

  const dados = (await resp.json().catch(() => ({}))) as RespostaImagem;
  if (!resp.ok) {
    return { ok: false, erro: dados.error?.message ?? `o provedor respondeu ${resp.status}` };
  }

  const item = dados.data?.[0];
  if (!item) return { ok: false, erro: "o provedor respondeu sem imagem" };

  try {
    const bytes = item.b64_json
      ? Buffer.from(item.b64_json, "base64")
      : item.url
        ? Buffer.from(await (await fetch(item.url)).arrayBuffer())
        : null;
    if (!bytes || bytes.length === 0) return { ok: false, erro: "a imagem veio vazia" };

    const chave = `marcas/${brandId}/arte/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
    return { ok: true, url: await uploadPublic(bytes, chave, "image/png") };
  } catch (e) {
    return { ok: false, erro: `a imagem veio, mas não consegui guardá-la: ${(e as Error).message}` };
  }
}
