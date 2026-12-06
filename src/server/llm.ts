import type { AiConfig } from "./settings";
import { usageFrom } from "./usage";

export type Uso = { prompt_tokens: number; completion_tokens: number; total_tokens: number };
export const USO_ZERO: Uso = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

/**
 * Primeiro JSON que dá pra aproveitar da resposta do modelo.
 *
 * Mesmo pedindo "somente JSON", é comum vir com uma frase antes ou uma cerca
 * de markdown em volta. Tentar o recorte entre chaves evita descartar uma
 * resposta inteira por causa de um "Claro! Aqui está:".
 */
export function extrairJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    const a = texto.indexOf("{");
    const b = texto.lastIndexOf("}");
    if (a >= 0 && b > a) {
      try {
        return JSON.parse(texto.slice(a, b + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/** chamada de chat que espera JSON de volta; nunca lança, devolve parsed null */
export async function chatJson(
  cfg: AiConfig,
  model: string,
  sys: string,
  user: string,
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<{ parsed: unknown; usage: Uso; erro?: string }> {
  try {
    const r = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: sys },
          { role: "user", content: user },
        ],
        temperature: opts.temperature ?? 0.85,
        max_tokens: opts.maxTokens ?? 900,
      }),
    });
    if (!r.ok) {
      const corpo = await r.text().catch(() => "");
      return { parsed: null, usage: USO_ZERO, erro: `provedor respondeu ${r.status}: ${corpo.slice(0, 200)}` };
    }
    const data = await r.json();
    return {
      parsed: extrairJson(String(data?.choices?.[0]?.message?.content ?? "")),
      usage: usageFrom(data),
    };
  } catch (e) {
    return { parsed: null, usage: USO_ZERO, erro: e instanceof Error ? e.message : "falha na chamada" };
  }
}
