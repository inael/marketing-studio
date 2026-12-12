import { ETAPAS, type Etapa } from "./etapas";

/**
 * Feed e Stories são duas operações, não dois botões.
 *
 * Um post estático nasce de um assunto e vira legenda mais arte. Um story ou
 * reel nasce de uma ideia e vira roteiro em cenas, storyboard e só então
 * vídeo — é a ordem com que isso é feito fora daqui, e empurrar os dois pelo
 * mesmo trilho fazia o quadro mentir sobre um dos dois: "Redação" não escreve
 * um reel, e "Design" não grava cena.
 *
 * Então o formato decide o caminho, e o caminho começa no tipo do post, que já
 * existia no banco. Nada de um campo novo para a pessoa preencher dizendo algo
 * que o tipo já diz.
 */
export const FORMATOS = ["feed", "stories"] as const;
export type Formato = (typeof FORMATOS)[number];

export const ROTULO_FORMATO: Record<Formato, { label: string; descricao: string }> = {
  feed: {
    label: "Feed",
    descricao: "imagem e carrossel: o assunto vira legenda e arte",
  },
  stories: {
    label: "Stories e Reels",
    descricao: "vídeo vertical: a ideia vira roteiro, storyboard e cenas",
  },
};

/** o tipo do post diz o formato; carrossel e imagem vão para o feed */
export function formatoDoTipo(tipo: string | null | undefined): Formato {
  return tipo === "reel" || tipo === "story" ? "stories" : "feed";
}

/**
 * O caminho de cada formato, na ordem em que o card anda.
 *
 * Os dois compartilham as pontas (a ideia entra igual, a aprovação final e o
 * agendamento são os mesmos) e divergem no meio, que é onde o trabalho é de
 * fato diferente:
 *
 * - Feed: Redação escreve a legenda, Revisão de marca confere o texto.
 * - Stories: Roteiro quebra a ideia em cenas com narração, e o Storyboard
 *   desenha cada cena em imagem. O storyboard é a prova: é olhando as cenas
 *   em quadro que se decide se vale gastar geração de vídeo, e não depois.
 *
 * `aprovacao_copy` serve aos dois, com nome diferente em cada um: no feed ela
 * aprova a copy, nos stories aprova o roteiro já ilustrado. Reaproveitar a
 * etapa em vez de criar uma gêmea mantém uma regra só de quem pode aprovar.
 */
export const ETAPAS_DO_FORMATO: Record<Formato, readonly Etapa[]> = {
  feed: [
    "entrada",
    "adaptacao",
    "redacao",
    "revisao_copy",
    "aprovacao_copy",
    "design",
    "revisao_arte",
    "aprovacao_arte",
    "pronta",
  ],
  stories: [
    "entrada",
    "adaptacao",
    "roteiro",
    "storyboard",
    "aprovacao_copy",
    "design",
    "revisao_arte",
    "aprovacao_arte",
    "pronta",
  ],
};

/** true quando a etapa pertence ao caminho daquele formato */
export function etapaDoFormato(etapa: Etapa, formato: Formato): boolean {
  return ETAPAS_DO_FORMATO[formato].includes(etapa);
}

/**
 * De qual formato é esta etapa, quando ela só existe em um.
 *
 * Serve ao quadro: na visão de Feed as raias de Roteiro e Storyboard não devem
 * aparecer, e na de Stories as de Redação e Revisão de marca também não.
 * null quer dizer que a etapa é das duas.
 */
export function formatoExclusivoDaEtapa(etapa: Etapa): Formato | null {
  const noFeed = ETAPAS_DO_FORMATO.feed.includes(etapa);
  const noStories = ETAPAS_DO_FORMATO.stories.includes(etapa);
  if (noFeed && noStories) return null;
  return noFeed ? "feed" : "stories";
}

/**
 * O nome da etapa na língua do formato.
 *
 * A mesma etapa faz trabalhos diferentes nos dois caminhos, e chamar as duas
 * de "Design" obrigaria quem olha a traduzir de cabeça. Em stories, Design é
 * onde as cenas viram vídeo; a aprovação do meio aprova o roteiro, não a copy.
 */
const ROTULO_STORIES: Partial<Record<Etapa, string>> = {
  aprovacao_copy: "Aprovação do roteiro",
  design: "Geração das cenas",
  revisao_arte: "Revisão do vídeo",
  aprovacao_arte: "Aprovação do vídeo",
};

export function rotuloNoFormato(etapa: Etapa, formato: Formato, padrao: string): string {
  if (formato === "stories" && ROTULO_STORIES[etapa]) return ROTULO_STORIES[etapa]!;
  return padrao;
}

/** a primeira etapa do caminho; é onde todo card nasce */
export function primeiraEtapa(formato: Formato): Etapa {
  return ETAPAS_DO_FORMATO[formato][0];
}

/** as etapas já vencidas deste card, na ordem do caminho DELE */
export function anterioresNoFormato(atual: Etapa, formato: Formato): Etapa[] {
  const caminho = ETAPAS_DO_FORMATO[formato];
  const i = caminho.indexOf(atual);
  return i <= 0 ? [] : [...caminho.slice(0, i)];
}

// Trava de consistência: toda etapa de um caminho tem de existir no vocabulário
// geral, senão a validação de `moverEtapa` recusaria um destino que o próprio
// caminho manda usar. Falha na carga do módulo, que é quando dá para corrigir.
for (const formato of FORMATOS) {
  for (const e of ETAPAS_DO_FORMATO[formato]) {
    if (!(ETAPAS as readonly string[]).includes(e)) {
      throw new Error(`etapa "${e}" do formato ${formato} não está em ETAPAS`);
    }
  }
}
