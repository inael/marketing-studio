import React from "react";
import { IB03 } from "../../data/copy";
import { ReelMaster } from "./ReelMaster";
import voWords from "../../data/vo/ib03a-words.json";

/**
 * Variante A — agressiva positiva.
 * Hook: "EU PAGO SEU DIAGNÓSTICO*"
 * Talking head: Inael (legacy-ib02) — persona empreendedor, mais alinhada com pitch B2B.
 */
export const Reel03A: React.FC = () => (
  <ReelMaster
    copy={{ ...IB03, closeCTA: "Chama no zap · #IB03" }}
    videoSrc="talking/legacy-ib02.mp4"
    audioSrc="audio/ib03a-vo.mp3"
    voWords={voWords.words}
    painItems={[
      "Consultor cobra R$ 500/h",
      "Diagnóstico vira pitch",
      "Ninguém volta com o mapa",
      "Você sai igual",
    ]}
    splitAHeader="Diagnóstico normal:"
    fullscreenLabel={"EU PAGO\nSEU\nDIAGNÓSTICO*"}
    fullscreenBenefit="* explico no zap"
    splitBBenefit={"Você chama.\nEu olho.\nVocê sai melhor."}
    splitBSeals={["Sem custo pra você", "Sem pegadinha", "* explico no zap"]}
    productTag="#IB03"
    waMsg="manda #IB03 no meu zap"
  />
);
