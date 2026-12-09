import { marcasPublicaveis } from "./publicavel-db";
import { resumoDaFalta } from "./publicavel";
import { listBrands } from "./brands";
import { cicloDeSettings } from "./ciclo";
import { getAiConfig, getSettings } from "./settings";
import { generateSuggestions, gerarPelaCasa, type Idea } from "./planner";
import { pilaresDaMarca } from "./pilares-db";
import { distribuir } from "./pilares";
import { createPost, listTodayAutoDrafts, setPostStatus, type Post } from "./posts";
import { publishPost } from "./publish";
import { marcarAprovacao } from "./posts";

const TIPOS: Post["tipo"][] = ["image", "carousel", "reel", "story"];
const asTipo = (f?: string): Post["tipo"] => (TIPOS.includes(f as Post["tipo"]) ? (f as Post["tipo"]) : "image");

/**
 * Cron da manhã: para cada marca ativa, o time gera sugestões e as melhores
 * viram RASCUNHOS (origem=auto), prontos pra você aprovar. Opt-in via
 * app_settings.automacao_ativa = "on". Não publica nada — só cria rascunho.
 */
export async function planMorning(): Promise<{ ok: boolean; skipped?: string; brands?: unknown[] }> {
  const settings = await getSettings();
  if (settings.automacao_ativa !== "on") return { ok: true, skipped: "automacao_ativa desligada" };

  const cfg = await getAiConfig(settings);
  if (!cfg) return { ok: true, skipped: "sem IA de texto configurada" };

  const brands = await listBrands();
  const out: unknown[] = [];
  const alvo = cicloDeSettings(settings).postsPorCiclo;

  // Trava da spec R2: marca sem canal publicável não recebe geração. Cada
  // pauta gerada para uma marca sem saída é crédito de LLM gasto em conteúdo
  // que não tem como ir ao ar. Em quatro meses isso rendeu 43 rascunhos e 1
  // post publicado.
  const estado = await marcasPublicaveis();

  for (const brand of brands) {
    const pode = estado.get(brand.id);
    if (pode && !pode.ok) {
      out.push({ brand: brand.slug, bloqueado: resumoDaFalta(pode) });
      continue;
    }
    try {
      // A pauta passa a ser distribuída pelos PILARES da marca, e não mais na
      // proporção fixa de 2 notícias para 1 concorrente.
      //
      // O que isso corrige: a proporção antiga só conhecia fonte externa, então
      // os três pilares da casa (Serviço, Prova, Bastidor) nunca saíam. Os
      // rascunhos da `itbooster` em 09/12/2026 provam o efeito: "Xiaomi lança",
      // "SUV elétrico da BYD", "BYD lidera vendas". A marca pagava LLM para
      // falar de outras empresas, e o pilar que diz o que ela vende ficava
      // eternamente vazio. `distribuir` já existia em pilares.ts, testada, e
      // nunca tinha sido chamada por ninguém.
      const pilares = await pilaresDaMarca(brand.id);
      const vagas = distribuir(pilares, alvo);

      // As fontes externas são buscadas uma vez só, mesmo que dois pilares
      // dinâmicos peçam vaga: a chamada de RSS e de concorrente é a parte cara.
      const precisaDeFora = vagas.some((v) => v.pilar.tipo === "dinamico" && v.vagas > 0);
      const externas = precisaDeFora
        ? await generateSuggestions(brand, cfg)
        : { noticias: [] as Idea[], concorrentes: [] as Idea[] };
      const fila: Record<string, Idea[]> = {
        noticia: [...externas.noticias],
        concorrente: [...externas.concorrentes],
      };

      let n = 0;
      const vazios: string[] = [];
      for (const { pilar, vagas: quantas } of vagas) {
        for (let i = 0; i < quantas; i++) {
          const idea =
            pilar.tipo === "dinamico"
              ? (fila[pilar.chave] ?? []).shift()
              : await gerarPelaCasa(brand, cfg, pilar);
          if (!idea?.legenda) {
            vazios.push(pilar.chave);
            continue;
          }
          await createPost({
            brand_id: brand.id,
            tipo: asTipo(idea.formato),
            formato: "sem_personagem",
            legenda: idea.legenda,
            assunto: idea.titulo ?? null,
            justificativa: idea.justificativa ?? null,
            hashtags: [],
            media: [],
            status: "draft",
            origem: "auto",
            // o card passa a dizer de qual pilar ele veio; a coluna existe
            // desde a migration 0020 e também nunca tinha sido preenchida
            pilar: pilar.chave,
          });
          n++;
        }
      }
      // Vaga não preenchida é informação, não silêncio: pilar fixo sem dossiê e
      // pilar dinâmico sem sinal falham por motivos diferentes, e quem lê o
      // retorno do cron precisa saber qual dos dois foi.
      out.push({ brand: brand.slug, drafts: n, ...(vazios.length ? { semPauta: vazios } : {}) });
    } catch (e) {
      out.push({ brand: brand.slug, error: e instanceof Error ? e.message : "erro" });
    }
  }
  return { ok: true, brands: out };
}

/**
 * Cron do gestor: se você não aprovou manualmente até o horário, o gestor
 * aprova e publica o melhor rascunho automático DO DIA que já tiver mídia.
 * Opt-in via app_settings.automacao_gestor = "on". Rascunhos sem mídia ficam
 * intactos (auto-publicar exige imagem/vídeo).
 */
export async function managerAutopilot(): Promise<{ ok: boolean; skipped?: string; brands?: unknown[] }> {
  const settings = await getSettings();
  if (settings.automacao_gestor !== "on") return { ok: true, skipped: "automacao_gestor desligada" };

  const brands = await listBrands();
  const out: unknown[] = [];
  const alvo = cicloDeSettings(settings).postsPorCiclo;

  // Mesma trava do planMorning. Aqui ela evita algo pior que gasto: o gestor
  // aprovaria e tentaria publicar num canal que não existe, deixando o post
  // como falhado por um motivo que nada tem a ver com o conteúdo.
  const estado = await marcasPublicaveis();

  for (const brand of brands) {
    const pode = estado.get(brand.id);
    if (pode && !pode.ok) {
      out.push({ brand: brand.slug, bloqueado: resumoDaFalta(pode) });
      continue;
    }
    try {
      const drafts = await listTodayAutoDrafts(brand.id);
      const publishable = drafts.filter((d) => Array.isArray(d.media) && d.media.length > 0);
      if (!publishable.length) {
        out.push({ brand: brand.slug, acao: drafts.length ? "rascunhos sem mídia, pulado" : "nada pendente" });
        continue;
      }
      // gestor publica até a meta do ciclo, do topo da fila para baixo.
      // Antes era sempre um só; agora respeita "posts por ciclo" da Config.
      const escolhidos = publishable.slice(0, alvo);
      for (const chosen of escolhidos) {
        await setPostStatus(chosen.id, "approved");
        // o card precisa dizer que foi o piloto, e não uma pessoa, que liberou
        await marcarAprovacao(chosen.id, "Gestor automático", "gestor");
        const r = await publishPost(chosen.id);
        out.push({ brand: brand.slug, post: chosen.id, ...(r.ok ? { publicado: true } : { erro: r.error }) });
      }
    } catch (e) {
      out.push({ brand: brand.slug, error: e instanceof Error ? e.message : "erro" });
    }
  }
  return { ok: true, brands: out };
}
