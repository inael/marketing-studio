import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame, interpolate } from "remotion";
import React from "react";
import { Colors } from "../theme-v2";

/**
 * Talking head fullscreen (ou dentro do split-screen).
 * Fix: `focal` controla objectPosition pra manter rosto visível quando o video
 * é cortado (ex.: metade inferior do split). Default é "center 30%" — puxa
 * o rosto pra cima da moldura.
 */
export const TalkingHead: React.FC<{
  videoSrc?: string;
  imgSrc?: string;
  startOffset?: number; // segundos do vídeo pra começar
  zoom?: [number, number];
  durationFrames: number;
  fromFrame?: number;
  focal?: string; // ex: "center 30%", "center top"
  scale?: number; // zoom extra pra ajudar a manter rosto no crop
}> = ({
  videoSrc,
  imgSrc,
  startOffset = 0,
  zoom = [1.05, 1.12],
  durationFrames,
  fromFrame = 0,
  focal = "center 30%",
  scale = 1,
}) => {
  const frame = useCurrentFrame();
  const local = frame - fromFrame;
  const t = interpolate(local, [0, durationFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const zoomScale = interpolate(t, [0, 1], zoom) * scale;

  return (
    <AbsoluteFill style={{ backgroundColor: Colors.bg, overflow: "hidden" }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `scale(${zoomScale})`,
          transformOrigin: focal,
        }}
      >
        {videoSrc ? (
          <OffthreadVideo
            src={staticFile(videoSrc)}
            startFrom={Math.floor(startOffset * 30)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: focal,
            }}
            muted
          />
        ) : imgSrc ? (
          <img
            src={staticFile(imgSrc)}
            alt="persona"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: focal,
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: Colors.fgMuted,
              fontFamily: "Inter",
              fontSize: 32,
              background: "linear-gradient(135deg,#0a0a0a,#1a1a1a)",
            }}
          >
            [persona placeholder]
          </div>
        )}
      </div>

      {/* Vinheta leve embaixo pra ancorar caption */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at center, transparent 55%, rgba(0,0,0,0.55))",
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};
