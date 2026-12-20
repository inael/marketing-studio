import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import React from "react";
import { Colors, Fonts } from "../theme-v2";

/**
 * Legendas sincronizadas por palavra usando timestamps do Whisper.
 * Renderiza a PALAVRA que corresponde ao frame atual (baseado em start/end em segundos).
 * Estilo lucasarrial/finscalebr: Bebas Neue upper-case, contorno preto grosso, centralizada.
 */
export type WordTiming = { word: string; start: number; end: number };

export const VoiceCaptions: React.FC<{
  words: WordTiming[];
  yOffset?: number; // deslocamento vertical (0 = centro)
  fontSize?: number;
  strokeWidth?: number;
}> = ({ words, yOffset = 260, fontSize = 130, strokeWidth = 8 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  // Palavra ativa
  const current = words.find((w) => t >= w.start && t < w.end);
  if (!current) return null;

  const raw = current.word.trim();
  const clean = raw.replace(/^[\.,;:!?]+|[\.,;:!?]+$/g, "");
  const display = (clean || raw).toUpperCase();

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          transform: `translateY(${yOffset}px)`,
          fontFamily: Fonts.caption,
          fontSize,
          fontWeight: 700,
          color: Colors.fg,
          textAlign: "center",
          lineHeight: 1,
          textTransform: "uppercase",
          letterSpacing: "-0.02em",
          WebkitTextStroke: `${strokeWidth}px ${Colors.captionStroke}`,
          paintOrder: "stroke fill",
          maxWidth: "88%",
          padding: "12px 20px",
          textShadow: "0 4px 24px rgba(0,0,0,0.7)",
        }}
      >
        {display}
      </div>
    </AbsoluteFill>
  );
};
