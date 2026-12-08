// O que cada etapa precisa ter pronto, e se já tem.
//
// Regra que mantém isto honesto: um item só existe quando há um dado no post
// capaz de responder por ele. Nada de "revisado ✓" sem nada no banco que diga
// que alguém revisou — item sem lastro vira enfeite, e enfeite em checklist é
// pior que ausência, porque o gestor passa a confiar num tique que não prova
// nada.
//
// Para a etapa que o card JÁ passou, a prova é o próprio histórico: ele só
// saiu de lá porque alguém (ou o gestor por IA) mandou. Por isso etapa passada
// é concluída por definição, e o detalhe de quem e quando vem do
// post_etapa_log. Ver `historicoDoCard` em workflow.ts.

import { ETAPAS, ROTULO_ETAPA, type Etapa } from "./etapas";

export type ItemCheck = {
  chave: string;
  label: string;
  feito: boolean;
  /** o que fazer quando não está feito; null quando não há ação direta */
  comoFazer: string | null;
};

export type EtapaCheck = {
  etapa: Etapa;
  label: string;
  itens: ItemCheck[];
  feitos: number;
  total: number;
  /** 0 a 100; 100 quando não há item a cobrar nesta etapa */
  pct: number;
};

/** o que o card tem de concreto, lido do post */
export type DadosDoCard = {
  assunto: string | null;
  justificativa: string | null;
  fonte: string | null;
  legenda: string;
  temArte: boolean;
  aprovadoPor: string | null;
  agendadoPara: string | null;
};

// Uma legenda de verdade tem corpo. Abaixo disso é rascunho de uma linha, que
// passaria no teste de "não está vazia" sem servir para publicar.
const MIN_LEGENDA = 40;

function itensDe(etapa: Etapa, d: DadosDoCard): ItemCheck[] {
  const texto = (s: string | null | undefined) => (s ?? "").trim();
  switch (etapa) {
    case "entrada":
      return [
        {
          chave: "assunto",
          label: "assunto escrito",
          feito: texto(d.assunto).length > 0,
          comoFazer: "abrir o post e escrever do que ele trata",
        },
        {
          chave: "fonte",
          label: "fonte do sinal registrada",
          feito: texto(d.fonte).length > 0,
          comoFazer: "dizer de onde veio a pauta",
        },
      ];
    case "adaptacao":
      return [
        {
          chave: "justificativa",
          label: "ângulo para esta marca defendido",
          feito: texto(d.justificativa).length > 0,
          comoFazer: "escrever por que este assunto serve a esta marca agora",
        },
      ];
    case "redacao":
      return [
        {
          chave: "legenda",
          label: "legenda escrita",
          feito: texto(d.legenda).length >= MIN_LEGENDA,
          comoFazer: "gerar ou escrever a legenda do post",
        },
      ];
    case "design":
      return [
        {
          chave: "arte",
          label: "arte gerada",
          feito: d.temArte,
          comoFazer: "gerar a imagem do post",
        },
      ];
    case "aprovacao_copy":
    case "aprovacao_arte":
      return [
        {
          chave: "decisao",
          label: "alguém decidiu (aprovar ou devolver)",
          feito: texto(d.aprovadoPor).length > 0,
          comoFazer: "aprovar ou reprovar o card",
        },
      ];
    case "pronta":
      return [
        {
          chave: "agenda",
          label: "horário de publicação definido",
          feito: texto(d.agendadoPara).length > 0,
          comoFazer: "agendar o post no calendário",
        },
      ];
    // Revisão de marca não tem, hoje, nenhum dado no post que prove que foi
    // feita. Em vez de inventar um tique, a etapa fica sem item: o histórico
    // mostra quem a moveu adiante, e isso é tudo o que de fato sabemos.
    case "revisao_copy":
    case "revisao_arte":
      return [];
  }
}

export function checarEtapa(etapa: Etapa, d: DadosDoCard): EtapaCheck {
  const itens = itensDe(etapa, d);
  const feitos = itens.filter((i) => i.feito).length;
  const total = itens.length;
  return {
    etapa,
    label: ROTULO_ETAPA[etapa],
    itens,
    feitos,
    total,
    pct: total === 0 ? 100 : Math.round((feitos / total) * 100),
  };
}

/** as etapas anteriores à atual, na ordem do fluxo */
export function etapasAnteriores(atual: Etapa): Etapa[] {
  const i = ETAPAS.indexOf(atual);
  return i <= 0 ? [] : ETAPAS.slice(0, i);
}
