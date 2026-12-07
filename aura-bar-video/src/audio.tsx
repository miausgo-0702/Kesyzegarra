// ─────────────────────────────────────────────────────────────
//  AUDIO: locución + música + efectos, mezclados y sincronizados.
//  - Locución: public/voice/<escena>.mp3  (npm run voice)
//  - Música y efectos: public/audio/*.wav (npm run sfx)
//  Volúmenes ajustables abajo. La música baja sola cuando habla la voz.
// ─────────────────────────────────────────────────────────────
import React from "react";
import { Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import { CUES } from "./cues";
import { SCENE_ORDER, sceneStart, totalSeconds, VOICE_LEAD, voiceDuration } from "./timing";

export const MUSIC_FILE = "audio/music.wav";
const VOL = {
  voice: 1.0,
  music: 0.5, // sin voz
  musicUnderVoice: 0.16, // con voz (ducking)
  sfx: 0.55,
};

const voiceSpans = SCENE_ORDER.map((k) => {
  const a = sceneStart(k) + VOICE_LEAD[k];
  return [a, a + voiceDuration(k)] as const;
});

/** 0 = sin voz, 1 = hablando (con rampas suaves de 0.3 s). */
const duckAmount = (t: number) => {
  let d = 0;
  for (const [a, b] of voiceSpans) {
    if (t >= a - 0.15 && t <= b + 0.1) return 1;
    const dist = t < a ? a - 0.15 - t : t - b - 0.1;
    d = Math.max(d, 1 - dist / 0.3);
  }
  return Math.max(0, d);
};

const Sfx: React.FC<{ file: string; at: number; volume?: number }> = ({ file, at, volume = 1 }) => {
  const { fps } = useVideoConfig();
  return (
    <Sequence from={Math.max(0, Math.round(at * fps))} name={`sfx ${file}`} layout="none">
      <Audio src={staticFile(`audio/${file}`)} volume={VOL.sfx * volume} />
    </Sequence>
  );
};

export const AudioLayer: React.FC = () => {
  const { fps } = useVideoConfig();
  const total = totalSeconds();
  const s = sceneStart;

  return (
    <>
      {/* Música con ducking y fundidos */}
      <Audio
        src={staticFile(MUSIC_FILE)}
        volume={(f) => {
          const t = f / fps;
          const fadeIn = Math.min(1, t / 0.6);
          const fadeOut = Math.min(1, Math.max(0, (total - t) / 1.8));
          const d = duckAmount(t);
          return (VOL.music * (1 - d) + VOL.musicUnderVoice * d) * fadeIn * fadeOut;
        }}
      />

      {/* Locución */}
      {SCENE_ORDER.map((k) => (
        <Sequence key={k} from={Math.round((s(k) + VOICE_LEAD[k]) * fps)} name={`voz ${k}`} layout="none">
          <Audio src={staticFile(`voice/${k}.mp3`)} volume={VOL.voice} />
        </Sequence>
      ))}

      {/* Efectos */}
      <Sfx file="neon.wav" at={s("intro") + CUES.intro.logoOn} volume={0.7} />
      <Sfx file="clink.wav" at={s("intro") + CUES.intro.clink - 0.02} volume={1} />
      <Sfx file="shimmer.wav" at={s("intro") + CUES.intro.clink + 0.05} volume={0.45} />
      {SCENE_ORDER.slice(1).map((k) => (
        <Sfx key={k} file="whoosh.wav" at={s(k) - 0.42} volume={0.55} />
      ))}
      <Sfx file="impact.wav" at={s("menu") + CUES.menu.priceHit + 0.4} volume={0.8} />
      <Sfx file="shimmer.wav" at={s("menu") + CUES.menu.priceHit + 0.45} volume={0.7} />
      <Sfx file="neon.wav" at={s("menu") + CUES.menu.priceIn} volume={0.4} />
      <Sfx file="neon.wav" at={s("outro") + 0.05} volume={0.4} />
      <Sfx file="shimmer.wav" at={s("outro") + CUES.outro.cta - 0.05} volume={0.75} />
    </>
  );
};
