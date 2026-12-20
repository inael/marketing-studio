import { AbsoluteFill, useCurrentFrame, interpolate } from "remotion";
import React from "react";
import { easings } from "../anim/easings";

/**
 * Split-screen vertical:
 * Top = dor / schematic UI
 * Bottom = talking head
 *
 * Fix reframe: `bottomShare` controla a proporção do bottom (0.55 default,
 * dando mais espaço pro rosto ficar visível). Antes era 0.5 e cortava cabeça.
 */
export const SplitScreen: React.FC<{
  top: React.ReactNode;
  bottom: React.ReactNode;
  fromFrame?: number;
  wipeFrames?: number;
  bottomShare?: number;
}> = ({ top, bottom, fromFrame = 0, wipeFrames = 12, bottomShare = 0.55 }) => {
  const frame = useCurrentFrame();
  const local = frame - fromFrame;
  const wipe = interpolate(local, [0, wipeFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easings.outCubic,
  });

  const topShare = 1 - bottomShare;
  const topPct = `${topShare * 100}%`;
  const bottomTopPct = `${topShare * 100}%`;
  const bottomHeightPct = `${bottomShare * 100}%`;

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: topPct,
          overflow: "hidden",
          transform: `translateY(${(1 - wipe) * -40}px)`,
          opacity: wipe,
        }}
      >
        {top}
      </div>

      <div
        style={{
          position: "absolute",
          top: bottomTopPct,
          left: 0,
          width: "100%",
          height: bottomHeightPct,
          overflow: "hidden",
          transform: `translateY(${(1 - wipe) * 40}px)`,
          opacity: wipe,
        }}
      >
        {bottom}
      </div>

      <div
        style={{
          position: "absolute",
          top: bottomTopPct,
          left: 0,
          width: "100%",
          height: 4,
          background: "linear-gradient(90deg, transparent, #ffffff33, transparent)",
          opacity: wipe,
          transform: "translateY(-2px)",
        }}
      />
    </AbsoluteFill>
  );
};
