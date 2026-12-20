import React from "react";
import { IB03 } from "../../data/copy";
import { ReelMaster } from "./ReelMaster";
import voWords from "../../data/vo/ib03c-words.json";

/**
 * Variante C — anti-freebie / cínica.
 * Hook: "DIAGNÓSTICO GRÁTIS É CILADA*"
 * Twist: "eu te pago pra fazer o diagnóstico".
 * Talking head: Inael (legacy-ib02).
 */
export const Reel03C: React.FC = () => (
  <ReelMaster
    copy={{ ...IB03, closeCTA: "Chama no zap · #IB03" }}
    videoSrc="talking/legacy-ib02.mp4"
    audioSrc="audio/ib03c-vo.mp3"
    voWords={voWords.words}
    painItems={[
      "Grátis vira pitch",
      "Cobrado é caro",
      "Consultor não escuta",
      "Você sai igual",
    ]}
    splitAHeader="Diagnóstico normal:"
    fullscreenLabel={"DIAGNÓSTICO\nGRÁTIS\nÉ CILADA*"}
    fullscreenBenefit="* aqui é diferente"
    splitBBenefit={"Eu te pago\npra fazer o\ndiagnóstico*"}
    splitBSeals={["Meu tempo vale o seu", "Sem pitch", "* explico no zap"]}
    productTag="#IB03"
    waMsg="manda #IB03 no meu zap"
  />
);
