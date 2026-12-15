// Em que posto o gestor por IA está trabalhando. Sem dependência nenhuma, de
// propósito: o card é componente de cliente e precisa do tipo e dos rótulos.

export const MODOS_GESTOR = ["off", "consultor", "auto"] as const;
export type ModoGestor = (typeof MODOS_GESTOR)[number];

/**
 * Três postos, não dois.
 *
 * A chave antiga era booleana e escondia a posição mais útil: o gestor olha
 * cada card, escreve o que faria e por que, e espera você julgar. Entre "faz
 * tudo sozinho" e "não faz nada" existe "me diz o que você acha" — e é nessa
 * posição que se aprende se dá para confiar nele no automático.
 */
export const ROTULO_MODO: Record<ModoGestor, { curto: string; frase: string }> = {
  off: {
    curto: "Desligado",
    frase: "não olha card nenhum: cada decisão espera uma pessoa",
  },
  consultor: {
    curto: "Consultor",
    frase: "analisa cada card e recomenda, mas quem decide é você",
  },
  auto: {
    curto: "Automático",
    frase: "decide sozinho quando o tempo do card vence",
  },
};

/**
 * O modo que vale, lido da config.
 *
 * `gestor_modo` manda. Quando ele não existe (workspace que vem de antes dos
 * três postos), a chave booleana antiga ainda responde: ligada virava
 * automático, e é isso que ela significava. Ler as duas evita que alguém que
 * tinha a automação ligada acorde com ela desligada depois do deploy.
 */
export function modoDoGestor(settings: Record<string, string>): ModoGestor {
  const m = settings.gestor_modo;
  if ((MODOS_GESTOR as readonly string[]).includes(m ?? "")) return m as ModoGestor;
  return settings.auto_aprovar_no_prazo === "on" ? "auto" : "off";
}

/**
 * UM POSTO POR DECISÃO, NÃO UM POSTO SÓ
 *
 * Um modo único para o gestor inteiro obriga a escolher entre dois extremos
 * ruins: ou ele não faz nada, ou ele também publica. E publicar é a única
 * decisão daqui que sai do escritório e aparece para o público; as outras no
 * máximo movem um card de coluna, e um erro nelas se desfaz arrastando de
 * volta. Tratar as duas coisas com a mesma chave é o que faz alguém deixar o
 * gestor desligado inteiro por medo de uma decisão só.
 *
 * Então cada decisão tem seu posto. O geral continua existindo e vale para
 * toda decisão que não foi configurada à parte, que é o caso comum: mexe-se
 * numa chave e as onze seguem junto.
 */
export const DECISOES = [
  "entrada",
  "adaptacao",
  "redacao",
  "revisao_copy",
  "roteiro",
  "storyboard",
  "aprovacao_copy",
  "design",
  "revisao_arte",
  "aprovacao_arte",
  "publicar",
] as const;
export type Decisao = (typeof DECISOES)[number];

export const ROTULO_DECISAO: Record<Decisao, { curto: string; frase: string }> = {
  entrada: { curto: "Aceitar a pauta", frase: "decidir se o assunto que chegou merece virar post" },
  adaptacao: { curto: "Adaptar à marca", frase: "ajustar o assunto ao tom e aos pilares da marca" },
  redacao: { curto: "Escrever a copy", frase: "liberar o texto escrito para a revisão" },
  revisao_copy: { curto: "Revisar a copy", frase: "conferir se o texto está dentro da marca" },
  roteiro: { curto: "Escrever o roteiro", frase: "liberar o roteiro do vídeo para o storyboard" },
  storyboard: { curto: "Fechar o storyboard", frase: "dar as cenas por prontas para virarem arte" },
  aprovacao_copy: { curto: "Aprovar a copy", frase: "o aceite final do texto, antes de desenhar" },
  design: { curto: "Gerar a arte", frase: "liberar a peça desenhada para a revisão" },
  revisao_arte: { curto: "Revisar a arte", frase: "conferir se a peça está dentro da marca" },
  aprovacao_arte: { curto: "Aprovar a arte", frase: "o aceite final da peça, antes de publicar" },
  publicar: {
    curto: "Publicar na rede",
    frase: "mandar o post ao ar. É a única decisão daqui que o público vê",
  },
};

/** a chave em `app_settings` de cada decisão */
export const chaveDaDecisao = (d: Decisao) => `gestor_modo_${d}`;

/**
 * Chaves que já existiam e significavam "automático" nesta decisão.
 *
 * Só a publicação tem uma: `automacao_gestor` era o liga-desliga do autopilot.
 * Ignorá-la faria quem está com a publicação automática ligada hoje acordar
 * com ela desligada depois do deploy, que é exatamente o tipo de mudança
 * silenciosa que ninguém pediu.
 */
const LEGADO: Partial<Record<Decisao, string>> = { publicar: "automacao_gestor" };

/**
 * O modo que vale para uma decisão.
 *
 * Ordem: a chave da própria decisão, depois o geral, e só então a chave antiga
 * daquela decisão. O geral vem antes do legado de propósito: quem foi na tela
 * e escolheu um posto para o gestor inteiro já disse o que queria, e a chave
 * velha não pode desfazer isso.
 */
export function modoDaDecisao(settings: Record<string, string>, decisao: Decisao): ModoGestor {
  const propria = settings[chaveDaDecisao(decisao)];
  if ((MODOS_GESTOR as readonly string[]).includes(propria ?? "")) return propria as ModoGestor;

  const geralGravado = settings.gestor_modo;
  if ((MODOS_GESTOR as readonly string[]).includes(geralGravado ?? "")) return geralGravado as ModoGestor;

  const legado = LEGADO[decisao];
  if (legado && settings[legado] === "on") return "auto";
  return modoDoGestor(settings);
}

/**
 * A decisão de uma etapa do quadro.
 *
 * `pronta` não é decisão: o card já terminou o fluxo e quem o move dali é a
 * publicação, que tem decisão própria.
 */
export function decisaoDaEtapa(etapa: string): Decisao | null {
  return (DECISOES as readonly string[]).includes(etapa) && etapa !== "publicar"
    ? (etapa as Decisao)
    : null;
}

/** atalho para o caminho mais comum: o modo que vale no card desta etapa */
export function modoDaEtapa(settings: Record<string, string>, etapa: string): ModoGestor {
  const d = decisaoDaEtapa(etapa);
  return d ? modoDaDecisao(settings, d) : "off";
}

/** alguma decisão está neste posto? evita varrer o banco quando nenhuma está */
export function algumaDecisaoEm(settings: Record<string, string>, modo: ModoGestor): boolean {
  return DECISOES.some((d) => modoDaDecisao(settings, d) === modo);
}

/** as decisões que fogem do posto geral, para a tela avisar sem precisar abrir */
export function decisoesForaDoPadrao(
  settings: Record<string, string>,
): { decisao: Decisao; modo: ModoGestor }[] {
  const geral = modoDoGestor(settings);
  return DECISOES.map((d) => ({ decisao: d, modo: modoDaDecisao(settings, d) })).filter(
    (x) => x.modo !== geral,
  );
}
