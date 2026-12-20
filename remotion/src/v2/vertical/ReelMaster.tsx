import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import React from "react";
import { V2Frames, V2Offsets } from "../../theme-v2";
import { ProductCopy } from "../../data/copy";
import { HookScene } from "./scenes/HookScene";
import { SplitAScene } from "./scenes/SplitAScene";
import { FullscreenSolutionScene } from "./scenes/FullscreenSolutionScene";
import { SplitBScene } from "./scenes/SplitBScene";
import { CloseScene } from "./scenes/CloseScene";
import { VoiceCaptions, WordTiming } from "../../primitives/VoiceCaptions";

/**
 * ReelMaster — orquestra 5 cenas + caption global sincronizada com o VO.
 * Recebe `voWords` (timestamps do Whisper) e overlaya VoiceCaptions no topo.
 */
export type ReelMasterProps = {
  copy: ProductCopy;
  videoSrc: string;
  audioSrc: string;
  voWords: WordTiming[];
  painItems: string[];
  splitAHeader: string;
  fullscreenLabel: string;
  fullscreenBenefit: string;
  splitBBenefit: string;
  splitBSeals: string[];
  productTag: string;
  waMsg: string;
};

export const ReelMaster: React.FC<ReelMasterProps> = (props) => {
  const {
    videoSrc,
    audioSrc,
    voWords,
    copy,
    painItems,
    splitAHeader,
    fullscreenLabel,
    fullscreenBenefit,
    splitBBenefit,
    splitBSeals,
    productTag,
    waMsg,
  } = props;

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Audio src={staticFile(audioSrc)} />

      <Sequence from={V2Offsets.hook} durationInFrames={V2Frames.hook}>
        <HookScene
          videoSrc={videoSrc}
          durationFrames={V2Frames.hook}
          productTag={productTag}
        />
      </Sequence>

      <Sequence from={V2Offsets.splitA} durationInFrames={V2Frames.splitA}>
        <SplitAScene
          videoSrc={videoSrc}
          painItems={painItems}
          header={splitAHeader}
          durationFrames={V2Frames.splitA}
        />
      </Sequence>

      <Sequence
        from={V2Offsets.fullscreen}
        durationInFrames={V2Frames.fullscreen}
      >
        <FullscreenSolutionScene
          label={fullscreenLabel}
          benefit={fullscreenBenefit}
          durationFrames={V2Frames.fullscreen}
        />
      </Sequence>

      <Sequence from={V2Offsets.splitB} durationInFrames={V2Frames.splitB}>
        <SplitBScene
          videoSrc={videoSrc}
          benefit={splitBBenefit}
          seals={splitBSeals}
          durationFrames={V2Frames.splitB}
        />
      </Sequence>

      <Sequence from={V2Offsets.close} durationInFrames={V2Frames.close}>
        <CloseScene
          productTag={productTag}
          ctaLine={copy.closeCTA.replace(/·.*/, "").trim()}
          waMsg={waMsg}
          durationFrames={V2Frames.close}
        />
      </Sequence>

      {/* Caption GLOBAL sincronizada com word timestamps do VO — em cima de tudo */}
      <VoiceCaptions words={voWords} yOffset={280} fontSize={140} />
    </AbsoluteFill>
  );
};
