import { sql } from "./db";
import { logUsage } from "./usage";
import { marcasPublicaveis } from "./publicavel-db";
import { resumoDaFalta } from "./publicavel";
import { listBrands } from "./brands";
import { cicloDeSettings } from "./ciclo";
import { getAiConfig, getSettings } from "./settings";
import { generateSuggestions, gerarPelaCasa, gerarSobreProduto, type Idea } from "./planner";
import { pilaresDaMarca } from "./pilares-db";
import { distribuir } from "./pilares";
import { CHAVE_PORTFOLIO, produtosDaCasa, ultimaVezPorPilar, ultimaVezPorProduto } from "./portfolio-db";
import { proximosProdutos } from "./rodizio-produtos";
import { createPost, listTodayAutoDrafts, setPostStatus, setPostMedia, type Post } from "./posts";
import { gerarImagem } from "./imagem";
import { padraoDoPilar, trechoDoPadraoVisual } from "./referencias";
import { nomeDoPilar } from "./pilares";
import { saldoDaAssinatura } from "./higgsfield-assinatura";
import {
  orcamentoDeArte,
  cabeOutraImagem,
  gastoDeArteHoje,
  imagensOpenRouterHoje,
  CREDITO_POR_IMAGEM,
  MARCA_OPENROUTER,
  PERSONA_AUTOMACAO,
  TETO_OR_DIA_PADRAO,
  type Orcamento,
} from "./arte-orcamento";
import { getOpenRouter } from "./imagem-openrouter";
import { publishPost } from "./publish";
import { marcarAprovacao } from "./posts";
import { modoDaDecisao, ROTULO_MODO } from "./gestor-modo";

const TIPOS: Post["tipo"][] = ["image", "carousel", "reel", "story"];
const asTipo = (f?: string): Post["tipo"] => (TIPOS.includes(f as Post["tipo"]) ? (f as Post["tipo"]) : "image");

/**
 * Cron da manhã: para cada marca ativa, o time gera sugestões e as melhores
 * viram RASCUNHOS (origem=auto), prontos pra você aprovar. Opt-in via
 * app_settings.automacao_ativa = "on". Não publica nada — só cria rascunho.
 */
/**
 * Lê saldo e configuração e devolve o orçamento desta execução.
 *
 * A aritmética do limite mora em `arte-orcamento.ts`, testada sem banco. Aqui
 * fica só a parte que precisa de rede: consultar o saldo da assinatura.
 */
async function orcamentoDaArte(settings: Record<string, string>): Promise<Orcamento> {
  const ligada = settings.arte_automatica === "on";
  const teto = settings.arte_teto_creditos;
  const piso = settings.arte_piso_saldo;
  if (!ligada) return orcamentoDeArte({ ligada, saldo: null, teto, piso });

  const s = await saldoDaAssinatura();
  return orcamentoDeArte({
    ligada,
    saldo: s.creditos,
    precisaLogin: s.precisaLogin,
    teto,
    piso,
    // o que a arte já consumiu hoje desconta do teto: sem isto, duas rodadas
    // no mesmo dia gastariam o teto duas vezes
    gastoHoje: await gastoDeArteHoje(sql),
  });
}

/**
 * Gera a arte dos posts recém-criados até o orçamento acabar.
 *
 * Para no primeiro erro que não seja de prompt vazio: se a assinatura caiu ou
 * o modelo sumiu, tentar nos outros nove posts só rende nove falhas iguais e
 * nove esperas de meio minuto. Falha de um post é registrada e a fila segue.
 */
async function gerarArteDoLote(
  posts: Post[],
  orcamento: Orcamento,
): Promise<{
  feitas: number;
  gastos: number;
  pulados?: string;
  erros?: string[];
  peloOpenRouter?: number;
} | null> {
  if (!posts.length) return null;

  // A assinatura não tem orçamento. Antes isto encerrava o lote; agora é a
  // pergunta que abre o desvio. O teto do desvio é contado no dia inteiro, e
  // não por execução, porque são duas rodadas de cron no mesmo dia.
  const alternativo = orcamento.restante <= 0 ? await getOpenRouter() : null;
  const desvio = Boolean(alternativo);
  let restamNoDesvio = desvio ? Math.max(0, TETO_OR_DIA_PADRAO - (await imagensOpenRouterHoje(sql))) : 0;
  if (orcamento.restante <= 0 && !desvio) {
    return { feitas: 0, gastos: 0, pulados: orcamento.motivo };
  }
  if (desvio && restamNoDesvio <= 0) {
    return { feitas: 0, gastos: 0, pulados: `${orcamento.motivo}; teto diário do OpenRouter atingido` };
  }

  let gastos = 0;
  let feitas = 0;
  let pelaAlternativa = 0;
  const erros: string[] = [];

  for (const p of posts) {
    if (desvio) {
      if (restamNoDesvio <= 0) {
        return {
          feitas,
          gastos,
          pulados: "teto diário do OpenRouter",
          peloOpenRouter: pelaAlternativa,
          ...(erros.length ? { erros } : {}),
        };
      }
    } else if (!cabeOutraImagem(orcamento.restante - gastos)) {
      return { feitas, gastos, pulados: "teto de crédito da execução", ...(erros.length ? { erros } : {}) };
    }
    // o prompt do analista é melhor que a legenda: ele já foi escrito pensando
    // na imagem, e a legenda é texto para ler, não para desenhar
    const prompt = (p.imagem_prompt ?? p.legenda ?? "").trim();
    if (!prompt) continue;

    const vertical = p.tipo === "reel" || p.tipo === "story";
    // mesmo padrao visual por tipo que a geracao manual usa: dois caminhos com
    // estetica diferente para o mesmo post seria o jeito de a marca ficar
    // inconsistente sem ninguem saber por que
    const pilarDoPost = (p as typeof p & { pilar?: string | null }).pilar ?? null;
    const padrao = await padraoDoPilar(p.brand_id, pilarDoPost);
    const comPadrao = [
      trechoDoPadraoVisual(padrao.refs, padrao.doPilar ? nomeDoPilar(pilarDoPost) : null),
      prompt,
    ]
      .filter(Boolean)
      .join(" ");
    const r = await gerarImagem(comPadrao, p.brand_id, vertical ? "vertical" : "quadrado", null, {
      ...(desvio ? { direto: "openrouter" as const } : {}),
    });

    // O crédito é cobrado na geração, antes da cópia no R2. Descontar só no
    // sucesso deixaria o teto cego justamente no caso que mais queima: a arte
    // sai, a guarda falha, e o laço segue gastando achando que não gastou.
    if (r.gastou) {
      const porFora = r.via === "openrouter";
      if (porFora) {
        pelaAlternativa++;
        restamNoDesvio--;
      } else {
        gastos += CREDITO_POR_IMAGEM;
      }
      // Registra o consumo para o teto poder ser DIÁRIO. Sem esta linha a soma
      // de `gastoDeArteHoje` seria sempre zero e o teto voltaria a valer por
      // execução. A persona "automacao" é o que separa este gasto do que uma
      // pessoa gera na tela: o teto limita o robô, não quem está trabalhando.
      //
      // Crédito e dólar em campos diferentes, de propósito: somar as duas
      // unidades numa só daria um número que não quer dizer nada no relatório.
      await logUsage({
        tipo: "imagem",
        persona: PERSONA_AUTOMACAO,
        brand_id: p.brand_id,
        credits: porFora ? 0 : CREDITO_POR_IMAGEM,
        ...(porFora
          ? { model: `${MARCA_OPENROUTER}${r.modelo ?? ""}`, cost: r.custoUsd ?? 0 }
          : {}),
      });
    }

    if (!r.ok) {
      erros.push(r.erro);
      // Falha que já custou crédito é falha de infraestrutura, não daquele
      // post: assinatura caída, bucket mal configurado, rede fora. Nos outros
      // nove posts o resultado seria idêntico, com nove cobranças a mais.
      if (r.gastou) break;
      continue;
    }
    await setPostMedia(p.id, [r.url]);
    feitas++;
  }

  return {
    feitas,
    gastos,
    ...(pelaAlternativa ? { peloOpenRouter: pelaAlternativa } : {}),
    ...(erros.length ? { erros } : {}),
  };
}

export async function planMorning(): Promise<{ ok: boolean; skipped?: string; brands?: unknown[] }> {
  const settings = await getSettings();
  if (settings.automacao_ativa !== "on") return { ok: true, skipped: "automacao_ativa desligada" };

  const cfg = await getAiConfig(settings);
  if (!cfg) return { ok: true, skipped: "sem IA de texto configurada" };

  const brands = await listBrands();
  const out: unknown[] = [];
  const alvo = cicloDeSettings(settings).postsPorCiclo;
  const orcamento = await orcamentoDaArte(settings);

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
      // o histórico impede que um pilar empatado em peso fique calado para
      // sempre por ter a ordem mais alta; foi o que aconteceu com o Portfólio
      const vagas = distribuir(pilares, alvo, await ultimaVezPorPilar(brand.id));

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

      // O portfólio da casa: quando a marca tem o pilar, ela fala de um produto
      // por vez, do que está calado há mais tempo. A fila é montada antes do
      // laço para que duas vagas no mesmo dia não caiam no mesmo produto.
      const vagasPortfolio = vagas.find((v) => v.pilar.chave === CHAVE_PORTFOLIO)?.vagas ?? 0;
      const filaProdutos =
        vagasPortfolio > 0
          ? proximosProdutos(
              await produtosDaCasa(brand.id),
              await ultimaVezPorProduto(brand.id),
              vagasPortfolio,
            )
          : [];

      let n = 0;
      const vazios: string[] = [];
      const criados: Post[] = [];
      for (const { pilar, vagas: quantas } of vagas) {
        for (let i = 0; i < quantas; i++) {
          // o produto desta vaga, quando a vaga é de portfólio; sai da fila
          // para que a próxima vaga do mesmo dia pegue outro produto
          const produto = pilar.chave === CHAVE_PORTFOLIO ? filaProdutos.shift() : undefined;
          const idea =
            pilar.tipo === "dinamico"
              ? (fila[pilar.chave] ?? []).shift()
              : pilar.chave === CHAVE_PORTFOLIO
                ? produto
                  ? await gerarSobreProduto(brand, cfg, pilar, produto)
                  : null
                : await gerarPelaCasa(brand, cfg, pilar);
          if (!idea?.legenda) {
            vazios.push(pilar.chave);
            continue;
          }
          const post = await createPost({
            brand_id: brand.id,
            tipo: asTipo(idea.formato),
            formato: "sem_personagem",
            legenda: idea.legenda,
            assunto: idea.titulo ?? null,
            justificativa: idea.justificativa ?? null,
            hashtags: Array.isArray(idea.hashtags) ? idea.hashtags : [],
            media: [],
            status: "draft",
            origem: "auto",
            // o card passa a dizer de qual pilar ele veio; a coluna existe
            // desde a migration 0020 e também nunca tinha sido preenchida
            pilar: pilar.chave,
            produto_slug: produto?.slug ?? null,
            // O analista escrevia o prompt da imagem em toda pauta e ele era
            // jogado fora aqui, junto com as hashtags. Quem clicava em "gerar
            // arte" depois montava um prompt do zero a partir da legenda, sem
            // saber que já existia um escrito para aquele post.
            analista: idea.analista ?? null,
            imagem_prompt: idea.imagem_prompt ?? null,
            fonte_url: idea.ref_url ?? null,
            fonte_label: idea.ref_label ?? null,
          });
          n++;
          criados.push(post);
        }
      }
      // A arte dos rascunhos recém-criados, enquanto houver orçamento. O teto é
      // da EXECUÇÃO, não de cada marca: o que a primeira marca gastar falta
      // para as seguintes, senão oito marcas multiplicariam o teto por oito.
      const arte = await gerarArteDoLote(criados, orcamento);
      if (arte) orcamento.restante -= arte.gastos;

      // Vaga não preenchida é informação, não silêncio: pilar fixo sem dossiê e
      // pilar dinâmico sem sinal falham por motivos diferentes, e quem lê o
      // retorno do cron precisa saber qual dos dois foi.
      out.push({
        brand: brand.slug,
        drafts: n,
        ...(vazios.length ? { semPauta: vazios } : {}),
        ...(arte ? { arte } : {}),
      });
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
  // Publicar tem posto próprio. É a única decisão do gestor que o público vê,
  // e por isso é a que mais gente quer desligada enquanto deixa o resto
  // andando. No consultor ele também não publica: o card aprovado espera uma
  // pessoa na tela de aprovação, que é onde a decisão de ir ao ar deve morar.
  const modo = modoDaDecisao(settings, "publicar");
  if (modo !== "auto") {
    return { ok: true, skipped: `publicação no modo ${ROTULO_MODO[modo].curto.toLowerCase()}` };
  }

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
