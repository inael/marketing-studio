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

import { ROTULO_ETAPA, type Etapa } from "./etapas";
import { anterioresNoFormato, rotuloNoFormato, type Formato } from "./formatos";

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
  /**
   * O estado das cenas, só para card de stories.
   *
   * `null` em card de feed, e é essa distinção que faz o Design cobrar coisas
   * diferentes nos dois caminhos: uma arte no estático, o vídeo de cada cena no
   * vertical. Um objeto vazio no lugar de null faria um carrossel ser cobrado
   * por cenas que ele nunca vai ter.
   */
  cenas: {
    total: number;
    comNarracao: number;
    comFrame: number;
    comVideo: number;
    aceitas: number;
  } | null;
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
    // O roteiro é feito de cenas, e cada cena precisa do que se vê e do que se
    // ouve. Um roteiro de uma cena só não é roteiro: é uma foto com legenda, e
    // nesse caso o card devia ser de feed.
    case "roteiro":
      return [
        {
          chave: "cenas",
          label: "ideia quebrada em cenas",
          feito: (d.cenas?.total ?? 0) >= 2,
          comoFazer: "escrever o roteiro em pelo menos duas cenas",
        },
        {
          chave: "narracao",
          label: "cada cena com narração",
          feito: (d.cenas?.total ?? 0) > 0 && (d.cenas?.comNarracao ?? 0) === d.cenas?.total,
          comoFazer: "dizer o que se ouve em cada cena",
        },
      ];
    // O storyboard é a prova: é olhando os quadros que se decide se vale gastar
    // geração de vídeo. Sem o quadro de uma cena, essa decisão viraria aposta.
    case "storyboard":
      return [
        {
          chave: "frames",
          label: "cada cena desenhada em imagem",
          feito: (d.cenas?.total ?? 0) > 0 && (d.cenas?.comFrame ?? 0) === d.cenas?.total,
          comoFazer: "gerar o quadro de cada cena",
        },
        {
          chave: "aceitas",
          label: "quadros conferidos",
          feito: (d.cenas?.total ?? 0) > 0 && (d.cenas?.aceitas ?? 0) === d.cenas?.total,
          comoFazer: "marcar cada quadro como bom, ou gerar de novo",
        },
      ];
    case "design":
      // A mesma etapa entrega coisas diferentes nos dois caminhos: no feed é
      // uma arte; nos stories é o vídeo de cada cena. Cobrar "arte gerada" de
      // um reel faria o card passar com uma imagem só e nenhum vídeo.
      if (d.cenas) {
        return [
          {
            chave: "videos",
            label: "cada cena gerada em vídeo",
            feito: d.cenas.total > 0 && d.cenas.comVideo === d.cenas.total,
            comoFazer: "gerar o vídeo de cada cena do storyboard",
          },
        ];
      }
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

export function checarEtapa(etapa: Etapa, d: DadosDoCard, formato: Formato = "feed"): EtapaCheck {
  const itens = itensDe(etapa, d);
  const feitos = itens.filter((i) => i.feito).length;
  const total = itens.length;
  return {
    etapa,
    // o nome na língua do formato: "Geração das cenas" em vez de "Design"
    label: rotuloNoFormato(etapa, formato, ROTULO_ETAPA[etapa]),
    itens,
    feitos,
    total,
    pct: total === 0 ? 100 : Math.round((feitos / total) * 100),
  };
}

/**
 * As etapas anteriores à atual, na ordem do caminho DESTE card.
 *
 * O formato manda: um card de feed nunca passou por Roteiro, e um de stories
 * nunca passou por Redação. Com a lista geral de etapas, a linha do tempo de um
 * carrossel mostrava "Roteiro" e "Storyboard" como etapas vencidas que ele
 * seguiu sem cumprir — um alarme falso sobre trabalho que não existe no
 * caminho dele.
 */
export function etapasAnteriores(atual: Etapa, formato: Formato = "feed"): Etapa[] {
  return anterioresNoFormato(atual, formato);
}
