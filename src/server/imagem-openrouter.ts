// A arte pelo OpenRouter, para quando a Higgsfield não pode gerar.
//
// POR QUE EXISTE, DEPOIS DE TER SIDO TIRADO
//
// Em 08/12/2026 o desvio por outro provedor foi removido de propósito: a
// assinatura Higgsfield estava paga e cair em outro gerador misturava duas
// estéticas na mesma marca. Em 15/12/2026 o Inael pediu o contrário, e o
// motivo mudou os termos: a assinatura chegou a 9,84 créditos contra um piso
// de 100, e a esteira parou de produzir arte por uma semana. Uma marca com
// duas estéticas é um problema; uma marca que não publica há uma semana é
// outro, e o segundo é pior.
//
// O que torna a troca aceitável agora, e que não existia em dezembro:
//
//   1. O padrão visual por tipo de post já vai no prompt. A estética não
//      depende mais só do modelo: as mesmas instruções escritas vão para os
//      dois provedores.
//   2. Estes modelos aceitam imagem de entrada, então o retrato do personagem
//      pode ir junto como referência. Não é o Soul, e não vai ser o MESMO
//      rosto; é uma pessoa parecida. Está dito na tela, e por isso o fallback
//      não é escolhido sozinho para storyboard quando há Soul.
//   3. Fica registrado em quem gerou cada peça (`usage_events.model`), para o
//      relatório de custo não misturar crédito de assinatura com dólar.

import { getSettings } from "./settings";

/**
 * Nano Banana 3, o equivalente mais próximo do `nano_banana_pro` que a
 * Higgsfield usa aqui. Medido em 15/12/2026: US$ 0,036 por imagem, 1024x1024
 * em 1:1 e 756x1344 em 9:16, cerca de 7 segundos.
 *
 * Trocável em `app_settings.openrouter_imagem_modelo` sem deploy. Para ver o
 * catálogo: https://openrouter.ai/api/v1/models, campo
 * `architecture.output_modalities` contendo "image".
 */
export const MODELO_OR_PADRAO = "google/gemini-nano-banana-3";

export type ConfigOpenRouter = { apiKey: string; modelo: string };

/** null quando não há chave: o fallback simplesmente não existe nesse caso */
export async function getOpenRouter(
  settings?: Record<string, string>,
): Promise<ConfigOpenRouter | null> {
  const s = settings ?? (await getSettings());
  if (s.openrouter_arte !== "on") return null;
  const apiKey = s.openrouter_api_key?.trim();
  if (!apiKey) return null;
  return { apiKey, modelo: s.openrouter_imagem_modelo?.trim() || MODELO_OR_PADRAO };
}

export type ArteOpenRouter =
  | { ok: true; bytes: Buffer; mime: string; modelo: string; custo: number }
  | { ok: false; erro: string };

type Conteudo =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

/**
 * Gera a imagem e devolve os bytes.
 *
 * Devolve bytes, e não uma URL, porque o que o OpenRouter responde é um data
 * URL em base64 que existe só naquela resposta. Quem chama guarda no R2, pelo
 * mesmo caminho da Higgsfield: um provedor novo não pode criar uma segunda
 * forma de a imagem chegar ao banco.
 */
export async function gerarPeloOpenRouter(
  cfg: ConfigOpenRouter,
  prompt: string,
  proporcao: string,
  /** URLs de imagens que o modelo deve usar como referência de aparência */
  referencias: string[] = [],
): Promise<ArteOpenRouter> {
  const conteudo: Conteudo[] = [{ type: "text", text: prompt }];
  for (const url of referencias.slice(0, 3)) {
    conteudo.push({ type: "image_url", image_url: { url } });
  }

  let r: Response;
  try {
    r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "content-type": "application/json",
        // o OpenRouter usa estes dois no painel para separar o gasto por app
        "HTTP-Referer": "https://midiaplay.net",
        "X-Title": "marketing-studio",
      },
      body: JSON.stringify({
        model: cfg.modelo,
        modalities: ["image", "text"],
        image_config: { aspect_ratio: proporcao },
        messages: [{ role: "user", content: conteudo }],
      }),
    });
  } catch (e) {
    return { ok: false, erro: `não consegui falar com o OpenRouter: ${(e as Error).message}` };
  }

  type Resposta = {
    choices?: { message?: { images?: { image_url?: { url?: string } }[] } }[];
    usage?: { cost?: number };
    error?: { message?: string };
  };
  let j: Resposta;
  try {
    j = (await r.json()) as Resposta;
  } catch {
    return { ok: false, erro: `o OpenRouter respondeu ${r.status} sem JSON` };
  }
  if (!r.ok) {
    return { ok: false, erro: `o OpenRouter recusou (${r.status}): ${j.error?.message ?? "sem motivo"}` };
  }

  const dataUrl = j.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!dataUrl) {
    // acontece quando o modelo entende o pedido como conversa e responde em
    // texto. Dizer isso é melhor que "falhou": o conserto é no prompt.
    return { ok: false, erro: "o modelo respondeu sem imagem (o prompt pode ter virado conversa)" };
  }

  const [cabecalho, base64] = dataUrl.split(",");
  if (!base64) return { ok: false, erro: "a imagem veio num formato que não sei ler" };
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length === 0) return { ok: false, erro: "a imagem veio vazia" };

  const mime = cabecalho?.match(/data:([^;]+)/)?.[1] ?? "image/png";
  return { ok: true, bytes, mime, modelo: cfg.modelo, custo: Number(j.usage?.cost ?? 0) };
}
