import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { fade } from "@remotion/transitions/fade";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import "./fonts";
import { AudioLayer } from "./audio";
import { Background } from "./components/Background";
import { Bokeh } from "./components/Bokeh";
import { Camera } from "./components/Camera";
import { FilmGrain } from "./components/FilmGrain";
import { LightSweep } from "./components/LightSweep";
import { SafeZoneGuide } from "./components/SafeArea";
import { SceneAudience } from "./scenes/SceneAudience";
import { SceneCustom } from "./scenes/SceneCustom";
import { SceneIntro } from "./scenes/SceneIntro";
import { SceneMenu } from "./scenes/SceneMenu";
import { SceneOutro } from "./scenes/SceneOutro";
import { SCENE_ORDER, SceneKey, sceneSeconds, sceneStart } from "./timing";
import { TRANSITION_SECONDS } from "./theme";

export type AuraVideoProps = { showSafeZones: boolean };

const COMPONENTS: Record<SceneKey, React.FC> = {
  intro: SceneIntro,
  audience: SceneAudience,
  menu: SceneMenu,
  custom: SceneCustom,
  outro: SceneOutro,
};

/** Deriva horizontal de cámara por escena (px), para variar el movimiento. */
const DRIFT: Record<SceneKey, number> = { intro: 0, audience: -10, menu: 8, custom: -6, outro: 0 };

export const AuraVideo: React.FC<AuraVideoProps> = ({ showSafeZones }) => {
  const { fps } = useVideoConfig();
  const transition = Math.round(TRANSITION_SECONDS * fps);
  const cuts = SCENE_ORDER.slice(1).map((k) => sceneStart(k));

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {/* Capas continuas */}
      <Background />
      <Bokeh count={40} />

      <TransitionSeries>
        {SCENE_ORDER.map((key, i) => {
          const isLast = i === SCENE_ORDER.length - 1;
          // Cada escena (menos la última) se alarga lo que dura el fundido,
          // así los cortes caen exactamente donde termina cada locución.
          const frames = Math.round(sceneSeconds(key) * fps);
          const duration = frames + (isLast ? 0 : transition);
          const Component = COMPONENTS[key];
          return (
            <React.Fragment key={key}>
              <TransitionSeries.Sequence durationInFrames={duration} name={key}>
                <Camera seconds={duration / fps} driftX={DRIFT[key]} zoom={key === "menu" ? 0.03 : 0.05}>
                  <Component />
                </Camera>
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

      <LightSweep cuts={cuts.map((c) => c + TRANSITION_SECONDS / 2)} />
      <FilmGrain />
      <AudioLayer />

      {showSafeZones && <SafeZoneGuide />}
    </AbsoluteFill>
  );
};
