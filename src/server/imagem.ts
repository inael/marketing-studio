// Geração de arte pela ASSINATURA da Higgsfield. Caminho único.
//
// POR QUE NÃO TEM ALTERNATIVA
//
// Já existiu aqui um desvio pelo proxy de texto (LiteLLM), que também gera
// imagem. Ele saiu de propósito, por decisão do Inael em 08/12/2026: a
// assinatura Higgsfield está paga, tem crédito que renova todo mês e tem os
// modelos ilimitados. Pagar de novo por fora, ou cair em outro provedor quando
// a Higgsfield falha, mistura duas estéticas na mesma marca e esconde o
// problema real em vez de mostrá-lo.
//
// Então aqui, quando a Higgsfield não responde, a geração FALHA e diz por quê.
// Falhar alto é o comportamento desejado: a arte errada publicada é pior que a
// arte que não saiu.
//
// COMO A ASSINATURA É ALCANÇADA
//
// Não é pela carteira de API (api.higgsfield.ai), que é cobrada à parte e está
// zerada. É pelo gateway do próprio site, o mesmo que a CLI oficial usa, com
// token OAuth renovável. Toda essa mecânica está em `higgsfield-assinatura.ts`.

import { getSettings } from "./settings";
import { uploadPublic } from "./r2";
import { gerarPelaAssinatura } from "./higgsfield-assinatura";

/**
 * Modelo padrão da arte, conferido no catálogo real do plano em 08/12/2026.
 *
 * Não é `nano_banana_pro_unlimited`: esse nome aparece no binário da CLI mas
 * NÃO existe no catálogo do gateway, e usá-lo dava 400. Os 153 job_types do
 * plano (61 de imagem) não expõem nenhum sufixo "unlimited"; o ilimitado é
 * tratamento de cobrança no site, não um modelo à parte.
 *
 * Trocável em `app_settings.imagem_modelo` sem deploy. Para ver o catálogo e
 * o que cada um aceita: `higgsfield model list --image` e
 * `higgsfield model get <job_type>`.
 */
export const MODELO_IMAGEM_PADRAO = "nano_banana_pro";

/**
 * `gastou` diz se a Higgsfield já cobrou, e existe por um erro que custou
 * crédito em 09/12/2026: a arte é paga na geração, mas a cópia no R2 vem
 * depois. Com o bucket mal configurado, sete imagens foram geradas e perdidas,
 * e quem chamou achou que nada tinha sido gasto, porque o retorno era só
 * `ok: false`. Teto de crédito que não conta o gasto malsucedido não é teto.
 */
export type ResultadoImagem =
  | { ok: true; url: string; gastou: true }
  | { ok: false; erro: string; gastou: boolean };

/** 1:1 para post quadrado, 9:16 para reel e story */
export type Formato = "quadrado" | "vertical";

const PROPORCAO: Record<Formato, string> = {
  quadrado: "1:1",
  vertical: "9:16",
};

/**
 * 1k, não o 2k que o modelo usa por padrão.
 *
 * O custo em crédito varia com a resolução (é o único campo do cost_schema), e
 * post de Instagram é entregue a 1080 px. Pedir 2k seria pagar mais por pixel
 * que a rede descarta na compressão.
 */
const RESOLUCAO = "1k";

/**
 * Gera a arte e guarda a cópia no R2.
 *
 * A cópia no R2 não é opcional: a URL que a Higgsfield devolve é temporária, e
 * foi exatamente assim que as fotos das marcas morreram antes, salvas como
 * link assinado que expirou semanas depois. O que vai para o banco é sempre o
 * endereço da cópia.
 */
export async function gerarImagem(
  prompt: string,
  /** null quando a peça não pertence a uma marca (retrato solto, teste) */
  brandId: string | null,
  formato: Formato = "quadrado",
  /**
   * O personagem treinado que deve aparecer na cena.
   *
   * Quando vem preenchido, a geração troca de modelo: o Soul só responde no
   * `soul_2`, e é ele que devolve SEMPRE o mesmo rosto. Sem isso, uma sequência
   * de seis cenas sai com seis pessoas parecidas mas diferentes, que é o tell
   * mais óbvio de vídeo feito por máquina. A descrição em texto não resolve:
   * o modelo lê o mesmo parágrafo e desenha outra cara.
   */
  soul?: { id: string; tipo: string } | null,
): Promise<ResultadoImagem> {
  const texto = prompt.trim();
  if (!texto) return { ok: false, erro: "sem prompt para gerar a imagem", gastou: false };

  const s = await getSettings();
  // o personagem manda no modelo: um soul treinado em soul_2 não gera em
  // nenhum outro, então escolher o modelo de Config aqui daria erro de API
  const modelo = soul ? (soul.tipo || "soul_2") : s.imagem_modelo || MODELO_IMAGEM_PADRAO;

  const r = await gerarPelaAssinatura(
    modelo,
    {
      prompt: texto,
      aspect_ratio: PROPORCAO[formato],
      resolution: RESOLUCAO,
      ...(soul ? { soul_id: soul.id } : {}),
    },
    { tipo: "images" },
  );

  if (!r.ok) {
    // o conselho vem junto com o erro: sem ele a pessoa vê "recusado" e não
    // tem como saber que o conserto é um login numa máquina com navegador
    return {
      ok: false,
      erro: r.precisaLogin
        ? `${r.erro}. Conecte a assinatura: \`higgsfield auth login\` e \`npm run hf:adotar\`.`
        : r.erro,
      gastou: false,
    };
  }

  const origem = r.urls[0];
  if (!origem) return { ok: false, erro: "a Higgsfield terminou o job sem devolver imagem", gastou: true };

  try {
    const resp = await fetch(origem);
    if (!resp.ok) {
      return { ok: false, erro: `não consegui baixar a arte gerada (${resp.status})`, gastou: true };
    }
    const bytes = Buffer.from(await resp.arrayBuffer());
    if (bytes.length === 0) return { ok: false, erro: "a imagem veio vazia", gastou: true };

    const extensao = origem.match(/\.(png|jpe?g|webp)(?:\?|$)/i)?.[1]?.toLowerCase() ?? "png";
    const tipo = extensao === "png" ? "image/png" : extensao === "webp" ? "image/webp" : "image/jpeg";
    const chave = `marcas/${brandId ?? "sem-marca"}/arte/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`;
    return { ok: true, url: await uploadPublic(bytes, chave, tipo), gastou: true };
  } catch (e) {
    return { ok: false, erro: `a imagem veio, mas não consegui guardá-la: ${(e as Error).message}`, gastou: true };
  }
}
