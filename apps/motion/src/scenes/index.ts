import type { SceneId } from '../audio/timeline';
import type { FilmScene } from '../motion/stage';
import { aiExplanation } from './AIExplanation';
import { brandClosing } from './BrandClosing';
import type { Ctx } from './context';
import { engineExplosion } from './EngineExplosion';
import { hiddenData } from './HiddenData';
import { liveTelemetry } from './LiveTelemetry';
import { scannerReveal } from './ScannerReveal';
import { steeringHook } from './SteeringHook';
import { vehicleQuestion } from './VehicleQuestion';
import { xrayReveal } from './XRayReveal';

type Make = (c: Ctx, get: (id: SceneId) => FilmScene) => FilmScene;

/** Cada cena recebe a vizinha que aparece dentro da sua janela de transição. */
export const SCENES: Record<SceneId, Make> = {
  steering: (c, get) => steeringHook(c, () => get('question')),
  question: (c, get) => vehicleQuestion(c, () => get('engine')),
  engine: (c, get) => engineExplosion(c, () => get('hidden')),
  hidden: (c, get) => hiddenData(c, () => get('scanner')),
  scanner: (c, get) => scannerReveal(c, () => get('xray')),
  xray: (c) => xrayReveal(c),
  live: (c, get) => liveTelemetry(c, () => get('xray'), () => get('ai')),
  ai: (c) => aiExplanation(c),
  closing: (c) => brandClosing(c),
};
