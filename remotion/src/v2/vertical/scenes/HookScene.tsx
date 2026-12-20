import { AbsoluteFill, useCurrentFrame, interpolate } from "remotion";
import React from "react";
import { Colors, Fonts } from "../../../theme-v2";
import { TalkingHead } from "../../../primitives/TalkingHead";
import { easings } from "../../../anim/easings";

/**
 * Cena 1 — Hook (~3s). Só talking head fullscreen + product tag no topo.
 * Caption sai pelo layer global (VoiceCaptions) do ReelMaster.
 */
export const HookScene: React.FC<{
  videoSrc: string;
  durationFrames: number;
  productTag: string;
}> = ({ videoSrc, durationFrames, productTag }) => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [0, 8], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easings.snap,
  });

  return (
    <AbsoluteFill>
      <TalkingHead
        videoSrc={videoSrc}
        durationFrames={durationFrames}
        zoom={[1.0, 1.06]}
        focal="center 30%"
      />

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: "42%",
          background:
            "linear-gradient(180deg, transparent, rgba(0,0,0,0.75))",
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          position: "absolute",
          top: 60,
          left: 60,
          padding: "8px 16px",
          border: `2px solid ${Colors.ib}`,
          color: Colors.ib,
          fontFamily: Fonts.caption,
          fontSize: 32,
          letterSpacing: "0.14em",
          opacity: enter,
          lineHeight: 1,
        }}
      >
        {productTag}
      </div>
    </AbsoluteFill>
  );
};
