import type { FilmScene } from '../../motion/stage';
import type { Ctx } from '../../scenes/context';
import type { SceneId } from '../tempo';
import { aiExplanation } from './AIExplanation';
import { appearanceReveal } from './AppearanceReveal';
import { brandClosing } from './BrandClosing';
import { inspectionDashboard } from './InspectionDashboard';
import { purchaseDecision } from './PurchaseDecision';
import { scannerConnection } from './ScannerConnection';
import { usedCarHook } from './UsedCarHook';
import { vehicleInspection } from './VehicleInspection';

type Make = (c: Ctx, get: (id: SceneId) => FilmScene) => FilmScene;

/** A roda (cena 1) e a lente (cena 2) mostram a mesma cena 3, vista pela mesma câmera. */
export const SCENES: Record<SceneId, Make> = {
  hook: (c, get) => usedCarHook(c, () => get('inside')),
  reveal: (c, get) => appearanceReveal(c, () => get('inside')),
  inside: (c) => vehicleInspection(c),
  scanner: (c) => scannerConnection(c),
  board: (c) => inspectionDashboard(c),
  ai: (c) => aiExplanation(c),
  decide: (c) => purchaseDecision(c),
  closing: (c) => brandClosing(c),
};
