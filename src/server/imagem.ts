// Geração de arte. A assinatura da Higgsfield primeiro, o OpenRouter depois.
//
// A ALTERNATIVA VOLTOU, E POR QUÊ
//
// Já existiu aqui um desvio pelo proxy de texto (LiteLLM). Ele saiu em
// 08/12/2026 com um argumento bom: a assinatura Higgsfield está paga, e cair
// em outro provedor mistura duas estéticas na mesma marca e esconde o problema
// real em vez de mostrá-lo.
//
// Em 15/12/2026 o Inael pediu a alternativa de volta, e os fatos tinham
// mudado: a assinatura chegou a 9,84 créditos contra um piso de 100, nenhuma
// arte saiu por uma semana, e 102 cards ficaram parados. "Falhar alto" só é
// bom enquanto alguém escuta; uma semana inteira sem produzir é falhar baixo.
//
// O desenho tenta ficar com o melhor dos dois:
//
//   - A Higgsfield continua sendo a primeira escolha, sempre. O fallback é
//     desvio, não empate: enquanto houver crédito lá, nada muda.
//   - O fallback é opt-in (`openrouter_arte`), então quem não quiser duas
//     estéticas simplesmente não liga.
//   - O resultado diz por onde passou (`via`), e isso chega ao card e ao
//     relatório de custo. Arte de outro provedor não se disfarça de arte da
//     assinatura.
//
// COMO A ASSINATURA É ALCANÇADA
//
// Não é pela carteira de API (api.higgsfield.ai), que é cobrada à parte e está
// zerada. É pelo gateway do próprio site, o mesmo que a CLI oficial usa, com
// token OAuth renovável. Toda essa mecânica está em `higgsfield-assinatura.ts`.

import { getSettings } from "./settings";
import { uploadPublic } from "./r2";
import { gerarPelaAssinatura } from "./higgsfield-assinatura";
import { getOpenRouter, gerarPeloOpenRouter } from "./imagem-openrouter";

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
export type ProvedorArte = "higgsfield" | "openrouter";

export type ResultadoImagem =
  | {
      ok: true;
      url: string;
      gastou: true;
      /** por onde a peça saiu: muda a unidade do custo e a estética */
      via: ProvedorArte;
      /** US$ quando veio do OpenRouter; a assinatura cobra em crédito */
      custoUsd?: number;
      modelo?: string;
    }
  // o erro também carrega custo e modelo porque a cobrança acontece na
  // geração: quando a imagem sai e a guarda no R2 falha, o dinheiro já foi, e
  // o teto do dia precisa enxergar isso
  | { ok: false; erro: string; gastou: boolean; via?: ProvedorArte; custoUsd?: number; modelo?: string };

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
  opcoes: {
    /**
     * Imagens que o fallback pode usar como referência de aparência, hoje o
     * retrato do personagem. A Higgsfield ignora: lá a identidade vai pelo
     * Soul, que é melhor.
     */
    referencias?: string[];
    /**
     * Pular a Higgsfield e ir direto ao OpenRouter. Quem já sabe que o saldo
     * acabou usa isto para não pagar meio minuto de espera por uma recusa
     * previsível, uma vez por post.
     */
    direto?: ProvedorArte;
  } = {},
): Promise<ResultadoImagem> {
  const texto = prompt.trim();
  if (!texto) return { ok: false, erro: "sem prompt para gerar a imagem", gastou: false };

  const s = await getSettings();
  const alternativo = await getOpenRouter(s);

  if (opcoes.direto === "openrouter") {
    if (!alternativo) {
      return { ok: false, erro: "a arte pelo OpenRouter não está ligada em Config", gastou: false };
    }
    return viaOpenRouter(alternativo, texto, formato, brandId, opcoes.referencias ?? []);
  }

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
    // A assinatura não respondeu. Antes de desistir, o desvio — quando ligado.
    // Um Soul treinado NÃO atravessa: lá o rosto é o mesmo por construção, e
    // aqui seria só parecido. Entregar "parecido" como se fosse o personagem
    // da marca é pior que avisar que a arte não saiu.
    if (alternativo && !soul) {
      const alt = await viaOpenRouter(alternativo, texto, formato, brandId, opcoes.referencias ?? []);
      if (alt.ok) return alt;
      return { ...alt, erro: `Higgsfield: ${r.erro}. OpenRouter: ${alt.erro}` };
    }

    // o conselho vem junto com o erro: sem ele a pessoa vê "recusado" e não
    // tem como saber que o conserto é um login numa máquina com navegador
    const comSoul =
      alternativo && soul
        ? ". O desvio pelo OpenRouter não foi usado porque esta peça tem personagem treinado, e lá o rosto sairia só parecido."
        : "";
    return {
      ok: false,
      erro: r.precisaLogin
        ? `${r.erro}. Conecte a assinatura: \`higgsfield auth login\` e \`npm run hf:adotar\`.${comSoul}`
        : `${r.erro}${comSoul}`,
      gastou: false,
      via: "higgsfield",
    };
  }

  const origem = r.urls[0];
  if (!origem)
    return {
      ok: false,
      erro: "a Higgsfield terminou o job sem devolver imagem",
      gastou: true,
      via: "higgsfield",
    };

  try {
    const resp = await fetch(origem);
    if (!resp.ok) {
      return {
        ok: false,
        erro: `não consegui baixar a arte gerada (${resp.status})`,
        gastou: true,
        via: "higgsfield",
      };
    }
    const bytes = Buffer.from(await resp.arrayBuffer());
    if (bytes.length === 0)
      return { ok: false, erro: "a imagem veio vazia", gastou: true, via: "higgsfield" };

    const extensao = origem.match(/\.(png|jpe?g|webp)(?:\?|$)/i)?.[1]?.toLowerCase() ?? "png";
    const tipo = extensao === "png" ? "image/png" : extensao === "webp" ? "image/webp" : "image/jpeg";
    return {
      ok: true,
      url: await uploadPublic(bytes, chaveNoR2(brandId, extensao), tipo),
      gastou: true,
      via: "higgsfield",
      modelo,
    };
  } catch (e) {
    return {
      ok: false,
      erro: `a imagem veio, mas não consegui guardá-la: ${(e as Error).message}`,
      gastou: true,
      via: "higgsfield",
    };
  }
}

const chaveNoR2 = (brandId: string | null, extensao: string) =>
  `marcas/${brandId ?? "sem-marca"}/arte/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`;

/**
 * O desvio, da chamada à cópia no R2.
 *
 * A cópia vale aqui pelo mesmo motivo de sempre, e com mais força: o
 * OpenRouter devolve a imagem embutida na resposta e não guarda nada. Sem o
 * upload, a arte existiria só na memória deste processo.
 */
async function viaOpenRouter(
  cfg: { apiKey: string; modelo: string },
  prompt: string,
  formato: Formato,
  brandId: string | null,
  referencias: string[],
): Promise<ResultadoImagem> {
  const r = await gerarPeloOpenRouter(cfg, prompt, PROPORCAO[formato], referencias);
  if (!r.ok) return { ok: false, erro: r.erro, gastou: false, via: "openrouter" };

  try {
    const extensao = r.mime.includes("png") ? "png" : r.mime.includes("webp") ? "webp" : "jpg";
    return {
      ok: true,
      url: await uploadPublic(r.bytes, chaveNoR2(brandId, extensao), r.mime),
      gastou: true,
      via: "openrouter",
      custoUsd: r.custo,
      modelo: r.modelo,
    };
  } catch (e) {
    return {
      ok: false,
      erro: `a imagem veio do OpenRouter, mas não consegui guardá-la: ${(e as Error).message}`,
      // já foi cobrada: o OpenRouter fatura a geração, não a entrega
      gastou: true,
      via: "openrouter",
      custoUsd: r.custo,
      modelo: r.modelo,
    };
  }
}
