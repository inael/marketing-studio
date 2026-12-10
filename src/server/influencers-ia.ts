import { getBrandById } from "./brands";
import { chatJson } from "./llm";
import { getAiConfig, getAiConfigReserva } from "./settings";
import { logUsage } from "./usage";
import { createInfluencer, type Influencer } from "./influencers";
import { iaPausadaPara } from "./ia-guarda";

const texto = (v: unknown, max = 600): string => String(v ?? "").trim().slice(0, max);

/**
 * Inventa personagens para a marca e já os cadastra.
 *
 * O campo que decide tudo é `aparencia`: ela precisa ser específica a ponto de
 * dois prompts diferentes produzirem a mesma pessoa. "Mulher jovem e simpática"
 * gera uma pessoa nova a cada imagem; é por isso que o prompt exige traços
 * concretos e verificáveis, e não adjetivos.
 */
export async function criarInfluencersComIA(input: {
  brandId: string | null;
  quantidade: number;
  briefing?: string;
}): Promise<{ ok: true; criados: Influencer[] } | { ok: false; error: string }> {
  const quantidade = Math.min(Math.max(1, Math.round(input.quantidade || 1)), 4);
  const cfg = (await getAiConfig()) ?? (await getAiConfigReserva());
  if (!cfg) return { ok: false, error: "nenhuma IA de texto configurada em /config" };

  const brand = input.brandId ? await getBrandById(input.brandId) : null;
  const pausada = await iaPausadaPara(input.brandId);
  if (pausada) return { ok: false, error: pausada };

  const sys = `Você cria personagens de UGC (gente comum que grava vídeo e foto com o celular) para marcas brasileiras. Devolva ${quantidade} ${quantidade === 1 ? "personagem" : "personagens"} diferentes entre si.

REGRAS DO CAMPO "aparencia" (o mais importante)
- Ele entra em TODO prompt de imagem e precisa reproduzir a MESMA pessoa sempre. Descreva traços concretos: formato do rosto, tom de pele, cor e corte exato do cabelo, cor dos olhos, sobrancelhas, marcas (sarda, pinta, cicatriz), altura e biotipo, óculos ou não, estilo de roupa habitual.
- Nada de adjetivo vago ("bonita", "carismática", "jovem moderna"): isso faz o modelo desenhar outra pessoa a cada vez.
- Pessoa brasileira comum, com cara de gente real, não de modelo publicitário. Varie etnia, biotipo e idade entre os personagens.
- 2 a 4 frases, em português.

OUTROS CAMPOS
- "nome": nome e sobrenome brasileiros plausíveis. "arroba": handle coerente, minúsculo, sem @.
- "voz": como fala em vídeo (ritmo, gírias, sotaque regional), 1 frase.
- "bio": quem é, o que faz da vida e por que falaria dessa marca, 1 ou 2 frases.
- "nicho": o assunto dela em 2 ou 3 palavras.
- "idade": número entre 18 e 65. "cidade": cidade brasileira coerente${brand?.cidade ? ` (a marca é de ${brand.cidade}, pode usar)` : ""}.
- Português do Brasil, sem travessão.

Responda SOMENTE JSON: {"influencers":[{"nome":"","arroba":"","genero":"","idade":0,"cidade":"","nicho":"","bio":"","aparencia":"","voz":""}]}`;

  const user = brand
    ? `MARCA: ${brand.nome}
SITE: ${brand.site_url || "não informado"}
TOM DE VOZ: ${brand.tom_voz || "não informado"}
${brand.cidade ? `CIDADE: ${brand.cidade}\n` : ""}${input.briefing ? `PEDIDO: ${input.briefing}` : "PEDIDO: perfis que combinem com o público dessa marca."}`
    : `MARCA: nenhuma em particular (personagens para uso geral).
${input.briefing ? `PEDIDO: ${input.briefing}` : "PEDIDO: perfis variados para conteúdo de UGC."}`;

  const { parsed, usage, erro } = await chatJson(cfg, cfg.model, sys, user, {
    temperature: 0.95,
    maxTokens: 1800,
  });
  await logUsage({
    persona: "Casting",
    tipo: "insight",
    model: cfg.model,
    brand_id: brand?.id ?? null,
    ...usage,
  });

  const lista = (parsed as { influencers?: unknown[] } | null)?.influencers;
  if (!Array.isArray(lista) || lista.length === 0) {
    return { ok: false, error: erro ?? "o modelo não devolveu nenhum personagem" };
  }

  const criados: Influencer[] = [];
  for (const bruto of lista.slice(0, quantidade)) {
    const x = bruto as Record<string, unknown>;
    const nome = texto(x.nome, 80);
    const aparencia = texto(x.aparencia, 900);
    // sem nome ou sem aparência o personagem não serve pra nada: pular é melhor
    // que cadastrar uma ficha que vai gerar uma pessoa diferente a cada post
    if (!nome || aparencia.length < 40) continue;
    const idade = Number(x.idade);
    criados.push(
      await createInfluencer({
        brand_id: input.brandId,
        nome,
        arroba: texto(x.arroba, 40).replace(/^@+/, "").toLowerCase() || null,
        genero: texto(x.genero, 30) || null,
        idade: Number.isFinite(idade) && idade >= 16 && idade <= 90 ? Math.round(idade) : null,
        cidade: texto(x.cidade, 80) || null,
        nicho: texto(x.nicho, 60) || null,
        bio: texto(x.bio, 400) || null,
        aparencia,
        voz: texto(x.voz, 300) || null,
      })
    );
  }

  if (criados.length === 0) {
    return { ok: false, error: "os personagens vieram sem aparência detalhada o bastante para manter o rosto" };
  }
  return { ok: true, criados };
}
