// ─────────────────────────────────────────────────────────────
//  TIEMPOS: cada escena dura lo que dura su locución (+ márgenes)
//  y las animaciones se sincronizan con las palabras habladas.
//  Los datos salen de src/voice-timings.json (npm run voice).
// ─────────────────────────────────────────────────────────────
import voice from "./voice-timings.json";

export type SceneKey = "intro" | "audience" | "menu" | "custom" | "outro";
export const SCENE_ORDER: SceneKey[] = ["intro", "audience", "menu", "custom", "outro"];

/** Segundos desde el inicio de la escena hasta que arranca la voz. */
export const VOICE_LEAD: Record<SceneKey, number> = {
  intro: 0.7, // primero el brindis y el logo, después la voz
  audience: 0.2,
  menu: 0.2,
  custom: 0.2,
  outro: 0.2,
};

/** Segundos que la escena sigue después de que termina la voz. */
export const VOICE_TAIL: Record<SceneKey, number> = {
  intro: 0.15,
  audience: 0.15,
  menu: 0.45, // el precio respira un poco
  custom: 0.2,
  outro: 1.4, // el CTA queda en pantalla
};

/** Duración mínima de cada escena (si no hay voz o es muy corta). */
const MIN_SECONDS: Record<SceneKey, number> = { intro: 4, audience: 4, menu: 6, custom: 4, outro: 4 };

type SceneVoice = { duration: number; words: { w: string; t: number }[] };
const scenes = (voice as { scenes: Record<string, SceneVoice> }).scenes;

export const voiceDuration = (key: SceneKey) => scenes[key]?.duration ?? 0;

export const sceneSeconds = (key: SceneKey) =>
  Math.max(MIN_SECONDS[key], VOICE_LEAD[key] + voiceDuration(key) + VOICE_TAIL[key]);

/** Inicio (s, absoluto en el video) de cada escena. */
export const sceneStart = (key: SceneKey) => {
  let acc = 0;
  for (const k of SCENE_ORDER) {
    if (k === key) return acc;
    acc += sceneSeconds(k);
  }
  return acc;
};

export const totalSeconds = () => SCENE_ORDER.reduce((a, k) => a + sceneSeconds(k), 0);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ]/g, "");

/**
 * Segundo (relativo a la escena) en que la voz dice `word` (la n-ésima aparición).
 * Si no se encuentra (p. ej. cambiaste el guion), devuelve `fallback`.
 */
export const wordAt = (key: SceneKey, word: string, fallback: number, nth = 0) => {
  const list = scenes[key]?.words ?? [];
  const hits = list.filter((w) => norm(w.w) === norm(word));
  const hit = hits[nth];
  return hit ? VOICE_LEAD[key] + hit.t : fallback;
};

/** Tiempos (relativos a la escena) de las palabras [from, to) de la locución. */
export const wordTimes = (key: SceneKey, from: number, count: number, fallbackStart = 0.3, step = 0.2) => {
  const list = scenes[key]?.words ?? [];
  return new Array(count)
    .fill(0)
    .map((_, i) => (list[from + i] ? VOICE_LEAD[key] + list[from + i].t : fallbackStart + i * step));
};
