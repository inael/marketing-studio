// Vocabulário do workflow, sem nenhuma dependência.
//
// Mora separado de `workflow.ts` de propósito: aquele módulo abre conexão de
// banco e sessão de login no topo, então qualquer arquivo que só precise saber
// o NOME das etapas arrastava o app inteiro junto — e os testes não rodavam.

/**
 * Todas as etapas que existem, de todos os caminhos.
 *
 * Esta lista é o vocabulário: serve para validar o que vem do banco e para a
 * config de minutos por etapa. O CAMINHO de cada formato vive em
 * `formatos.ts` — Feed não passa por Roteiro, e Stories não passa por
 * Redação. Uma lista só com a ordem de um dos dois faria o outro mentir.
 */
export const ETAPAS = [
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
  "pronta",
] as const;
export type Etapa = (typeof ETAPAS)[number];

export const TRILHAS = ["organico", "pago"] as const;
export type Trilha = (typeof TRILHAS)[number];

export const ROTULO_TRILHA: Record<Trilha, string> = { organico: "Orgânico", pago: "Pago" };

export const ROTULO_ETAPA: Record<Etapa, string> = {
  entrada: "Entrada",
  adaptacao: "Adaptação",
  redacao: "Redação",
  revisao_copy: "Revisão de marca (copy)",
  roteiro: "Roteiro",
  storyboard: "Storyboard",
  aprovacao_copy: "Aprovação da copy",
  design: "Design",
  revisao_arte: "Revisão de marca (arte)",
  aprovacao_arte: "Aprovação da arte",
  pronta: "Pronta",
};

/**
 * Quem trabalha em cada etapa automatizável; etapa fora daqui é de gente.
 *
 * Mora aqui, e não em `fila.ts`, porque a TELA precisa saber disso para não
 * mentir: sem essa lista, um card na Entrada aparecia como "parado, nenhum
 * agente foi acionado", como se alguém tivesse falhado, quando a Entrada
 * simplesmente não tem agente nenhum. `fila.ts` abre banco e LLM no topo e
 * não pode ser importado por um componente de cliente.
 */
export const AGENTE_DA_ETAPA: Partial<Record<Etapa, string>> = {
  redacao: "Estrategista editorial",
  roteiro: "Roteirista",
  storyboard: "Diretor de cena",
  design: "Designer",
};

/** o que o agente daquela etapa vai fazer, em uma linha, para a tela */
export const TAREFA_DA_ETAPA: Partial<Record<Etapa, string>> = {
  redacao: "escrevendo a legenda",
  roteiro: "quebrando a ideia em cenas",
  storyboard: "desenhando as cenas em imagem",
  design: "gerando a arte",
};

export function temAgente(etapa: Etapa): boolean {
  return Boolean(AGENTE_DA_ETAPA[etapa]);
}
