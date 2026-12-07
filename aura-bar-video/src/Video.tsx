import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { fade } from "@remotion/transitions/fade";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import "./fonts";
import { Background } from "./components/Background";
import { Bokeh } from "./components/Bokeh";
import { SafeZoneGuide } from "./components/SafeArea";
import { SceneAudience } from "./scenes/SceneAudience";
import { SceneCustom } from "./scenes/SceneCustom";
import { SceneIntro } from "./scenes/SceneIntro";
import { SceneMenu } from "./scenes/SceneMenu";
import { SceneOutro } from "./scenes/SceneOutro";
import { SCENE_SECONDS, TRANSITION_SECONDS } from "./theme";
// ─── AUDIO (opcional) ─────────────────────────────────────────
// 1) Copiá tu pista a public/audio/musica.mp3
// 2) Descomentá estas dos líneas y el bloque <Audio> de más abajo.
// import { Audio } from "@remotion/media";   // (npm i @remotion/media@<misma versión que remotion>)
// import { staticFile, interpolate } from "remotion";

export type AuraVideoProps = { showSafeZones: boolean };

/** Orden de las escenas. Cambiá el orden o quitá escenas desde acá. */
const SCENES: { key: keyof typeof SCENE_SECONDS; Component: React.FC }[] = [
  { key: "intro", Component: SceneIntro },
  { key: "audience", Component: SceneAudience },
  { key: "menu", Component: SceneMenu },
  { key: "custom", Component: SceneCustom },
  { key: "outro", Component: SceneOutro },
];

/** Duración total en frames (= suma de SCENE_SECONDS). */
export const getTotalFrames = (fps: number) =>
  SCENES.reduce((acc, s) => acc + Math.round(SCENE_SECONDS[s.key] * fps), 0);

export const AuraVideo: React.FC<AuraVideoProps> = ({ showSafeZones }) => {
  const { fps } = useVideoConfig();
  const transition = Math.round(TRANSITION_SECONDS * fps);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {/* Capas continuas (no se cortan entre escenas) */}
      <Background />
      <Bokeh />

      <TransitionSeries>
        {SCENES.map(({ key, Component }, i) => {
          const isLast = i === SCENES.length - 1;
          // Cada escena (menos la última) se alarga lo que dura el fundido,
          // así los cortes caen exactamente en los segundos de SCENE_SECONDS.
          const duration = Math.round(SCENE_SECONDS[key] * fps) + (isLast ? 0 : transition);
          return (
            <React.Fragment key={key}>
              <TransitionSeries.Sequence durationInFrames={duration} name={key}>
                <Component />
              </TransitionSeries.Sequence>
              {!isLast && (
                <TransitionSeries.Transition
                  presentation={fade()}
                  timing={linearTiming({ durationInFrames: transition })}
                />
              )}
            </React.Fragment>
          );
        })}
      </TransitionSeries>

      {/*
      <Audio
        src={staticFile("audio/musica.mp3")}
        volume={(f) => interpolate(f, [0, fps, getTotalFrames(fps) - fps, getTotalFrames(fps)], [0, 0.8, 0.8, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
      />
      */}

      {showSafeZones && <SafeZoneGuide />}
    </AbsoluteFill>
  );
};
