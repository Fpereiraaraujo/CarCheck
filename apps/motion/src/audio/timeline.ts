import { DURATION, start } from './markers';

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FRAMES = Math.round(DURATION * FPS);

/** Começo de cada cena, em segundos. Sai da narração: mudou a voz, os cortes acompanham. */
export const CUT = {
  steering: 0,
  question: start(1) - 0.05,
  engine: start(2) - 0.15,
  hidden: start(6) - 0.2,
  scanner: start(7) - 0.15,
  xray: start(8) - 0.2,
  live: start(9) - 0.05,
  ai: start(10),
  closing: start(11) - 0.05,
  end: DURATION,
} as const;
export type SceneId = Exclude<keyof typeof CUT, 'end'>;
export const ORDER: SceneId[] = ['steering', 'question', 'engine', 'hidden', 'scanner', 'xray', 'live', 'ai', 'closing'];
export const sceneAt = (t: number): SceneId => [...ORDER].reverse().find((id) => t >= CUT[id] - 1e-6) ?? 'steering';
