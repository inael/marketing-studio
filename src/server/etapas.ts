// Vocabulário do workflow, sem nenhuma dependência.
//
// Mora separado de `workflow.ts` de propósito: aquele módulo abre conexão de
// banco e sessão de login no topo, então qualquer arquivo que só precise saber
// o NOME das etapas arrastava o app inteiro junto — e os testes não rodavam.

export const ETAPAS = [
  "entrada",
  "adaptacao",
  "redacao",
  "revisao_copy",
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
  aprovacao_copy: "Aprovação da copy",
  design: "Design",
  revisao_arte: "Revisão de marca (arte)",
  aprovacao_arte: "Aprovação da arte",
  pronta: "Pronta",
};
