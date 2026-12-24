import type { BodyType } from '../src/vehicle';
import type { Point2 } from './shapes';

/**
 * Silhuetas genéricas, em metros, desenhadas para o CarCheck. Não copiam modelo nenhum.
 * Frente em +x; `top`/`bottom`/`half` são a parte de baixo, `roof`/`cabin` a cabine.
 * A mecânica fica no mesmo lugar em todas: muda a casca, a roda e o eixo de trás.
 */
export interface BodySpec {
  front: number;
  rear: number;
  wheel: { front: number; rear: number; y: number; z: number; radius: number };
  top: readonly Point2[];
  bottom: readonly Point2[];
  half: readonly Point2[];
  roof: readonly Point2[];
  cabin: readonly Point2[];
  /** Colunas das portas; `rearDoor` nulo quando não há porta de trás. */
  pillar: number;
  rearDoor: number | null;
  /** Vidro lateral: base e topo da frente, topo e base de trás. */
  window: { base: number; top: number; flat: number; rearFlat: number; rearTop: number; rearBase: number }; // prettier-ignore
  windshield: { base: number; top: number };
  backGlass: { base: number; top: number } | null;
  /** Caçamba aberta. */
  bed: { from: number; to: number } | null;
  rearSeat: boolean;
  /** Enquadramento do carro inteiro. */
  view: { x: number; y: number; size: number; wide: number };
}

const AXLE = { front: 1.36, y: 0.315, z: 0.77 } as const;

const NOSE_LOW = {
  top: [[1, 0.965], [1.5, 0.9], [1.9, 0.79], [2.12, 0.67], [2.25, 0.5]], // prettier-ignore
  bottom: [[1.6, 0.2], [2.05, 0.22], [2.25, 0.36]], // prettier-ignore
  half: [[0.9, 0.88], [1.6, 0.85], [1.95, 0.74], [2.15, 0.56], [2.25, 0.36]], // prettier-ignore
} as const;
const NOSE_HIGH = {
  top: [[1, 1.08], [1.5, 1.04], [1.88, 0.96], [2.08, 0.84], [2.2, 0.62]], // prettier-ignore
  bottom: [[1.6, 0.3], [2.02, 0.32], [2.2, 0.44]], // prettier-ignore
  half: [[0.9, 0.91], [1.6, 0.89], [1.92, 0.8], [2.1, 0.64], [2.2, 0.44]], // prettier-ignore
} as const;

export const BODIES: Record<BodyType, BodySpec> = {
  sedan: {
    front: 2.25,
    rear: -2.24,
    wheel: { ...AXLE, rear: -1.29, radius: 0.315 },
    top: [[-2.24, 0.66], [-2.16, 0.93], [-2.02, 1.04], [-1.6, 1.06], [-0.9, 1.0], [0, 0.97], ...NOSE_LOW.top], // prettier-ignore
    bottom: [[-2.24, 0.44], [-2.1, 0.3], [-1.6, 0.22], ...NOSE_LOW.bottom],
    half: [[-2.24, 0.6], [-2.12, 0.76], [-1.8, 0.85], [-1.1, 0.88], ...NOSE_LOW.half],
    roof: [[-1.78, 1.05], [-1.5, 1.14], [-1.0, 1.36], [-0.4, 1.46], [0.1, 1.44], [0.5, 1.29], [1.08, 0.965]], // prettier-ignore
    cabin: [[-1.78, 0.66], [-1.2, 0.78], [0.6, 0.79], [1.08, 0.7]], // prettier-ignore
    pillar: -0.2,
    rearDoor: -1.12,
    window: { base: 0.86, top: 0.48, flat: 0.1, rearFlat: -0.6, rearTop: -1.05, rearBase: -1.32 },
    windshield: { base: 1.04, top: 0.44 },
    backGlass: { base: -1.62, top: -1.0 },
    bed: null,
    rearSeat: true,
    view: { x: 0.12, y: 0.6, size: 2.0, wide: 1.36 },
  },
  hatch: {
    front: 2.25,
    rear: -1.96,
    wheel: { ...AXLE, rear: -1.29, radius: 0.315 },
    top: [[-1.96, 0.72], [-1.92, 0.98], [-1.75, 1.05], [-0.9, 1.0], [0, 0.97], ...NOSE_LOW.top], // prettier-ignore
    bottom: [[-1.96, 0.46], [-1.88, 0.32], [-1.6, 0.23], ...NOSE_LOW.bottom],
    half: [[-1.96, 0.68], [-1.88, 0.79], [-1.6, 0.85], [-1.1, 0.88], ...NOSE_LOW.half],
    roof: [[-1.9, 1.02], [-1.86, 1.1], [-1.7, 1.32], [-1.5, 1.43], [-1.1, 1.49], [-0.4, 1.51], [0.1, 1.48], [0.5, 1.32], [1.08, 0.965]], // prettier-ignore
    cabin: [[-1.9, 0.7], [-1.2, 0.79], [0.6, 0.79], [1.08, 0.7]], // prettier-ignore
    pillar: -0.2,
    rearDoor: -1.05,
    window: { base: 0.86, top: 0.48, flat: 0.1, rearFlat: -0.8, rearTop: -1.3, rearBase: -1.45 },
    windshield: { base: 1.04, top: 0.44 },
    backGlass: { base: -1.86, top: -1.56 },
    bed: null,
    rearSeat: true,
    view: { x: 0.2, y: 0.62, size: 1.9, wide: 1.34 },
  },
  suv: {
    front: 2.2,
    rear: -2.08,
    wheel: { ...AXLE, rear: -1.3, radius: 0.36 },
    top: [[-2.08, 0.84], [-2.03, 1.07], [-1.85, 1.16], [-0.9, 1.12], [0, 1.09], ...NOSE_HIGH.top], // prettier-ignore
    bottom: [[-2.08, 0.56], [-1.98, 0.42], [-1.65, 0.31], ...NOSE_HIGH.bottom],
    half: [[-2.08, 0.74], [-1.98, 0.84], [-1.7, 0.89], [-1.1, 0.91], ...NOSE_HIGH.half],
    roof: [[-2.0, 1.13], [-1.95, 1.24], [-1.8, 1.49], [-1.62, 1.6], [-1.2, 1.66], [-0.3, 1.68], [0.15, 1.64], [0.55, 1.46], [1.1, 1.08]], // prettier-ignore
    cabin: [[-2.0, 0.74], [-1.2, 0.82], [0.6, 0.82], [1.1, 0.74]], // prettier-ignore
    pillar: -0.2,
    rearDoor: -1.08,
    window: { base: 0.88, top: 0.5, flat: 0.12, rearFlat: -1.0, rearTop: -1.5, rearBase: -1.62 },
    windshield: { base: 1.06, top: 0.48 },
    backGlass: { base: -1.96, top: -1.68 },
    bed: null,
    rearSeat: true,
    view: { x: 0.12, y: 0.68, size: 2.05, wide: 1.3 },
  },
  pickup: {
    front: 2.2,
    rear: -2.72,
    wheel: { ...AXLE, rear: -1.74, radius: 0.365 },
    top: [[-2.72, 0.96], [-2.68, 1.08], [-2.5, 1.11], [-0.9, 1.1], [0, 1.09], ...NOSE_HIGH.top], // prettier-ignore
    bottom: [[-2.72, 0.58], [-2.62, 0.45], [-2.2, 0.36], ...NOSE_HIGH.bottom],
    half: [[-2.72, 0.8], [-2.62, 0.87], [-2.2, 0.9], [-1.1, 0.91], ...NOSE_HIGH.half],
    roof: [[-1.02, 1.08], [-0.99, 1.2], [-0.88, 1.52], [-0.72, 1.62], [-0.3, 1.67], [0.15, 1.64], [0.55, 1.46], [1.1, 1.08]], // prettier-ignore
    cabin: [[-1.02, 0.78], [-0.6, 0.82], [0.6, 0.82], [1.1, 0.74]], // prettier-ignore
    pillar: 0.0,
    rearDoor: -0.86,
    window: { base: 0.88, top: 0.5, flat: 0.12, rearFlat: -0.4, rearTop: -0.66, rearBase: -0.76 },
    windshield: { base: 1.06, top: 0.48 },
    backGlass: { base: -1.0, top: -0.86 },
    bed: { from: -1.12, to: -2.6 },
    rearSeat: true,
    view: { x: -0.2, y: 0.68, size: 2.2, wide: 1.4 },
  },
  van: {
    front: 2.2,
    rear: -2.24,
    wheel: { ...AXLE, rear: -1.42, radius: 0.335 },
    top: [[-2.24, 0.96], [-2.2, 1.1], [-0.9, 1.1], [0, 1.09], ...NOSE_HIGH.top], // prettier-ignore
    bottom: [[-2.24, 0.44], [-2.16, 0.34], [-1.7, 0.27], [1.0, 0.26], ...NOSE_HIGH.bottom],
    half: [[-2.24, 0.84], [-2.16, 0.89], [-1.1, 0.91], ...NOSE_HIGH.half],
    roof: [[-2.2, 1.09], [-2.17, 1.4], [-2.1, 1.72], [-1.9, 1.84], [-0.4, 1.86], [0.2, 1.8], [0.62, 1.56], [1.2, 1.05]], // prettier-ignore
    cabin: [[-2.2, 0.85], [0.4, 0.85], [1.2, 0.74]], // prettier-ignore
    pillar: 0.02,
    rearDoor: null,
    window: { base: 0.98, top: 0.6, flat: 0.34, rearFlat: 0.2, rearTop: 0.08, rearBase: 0.06 },
    windshield: { base: 1.14, top: 0.52 },
    backGlass: null,
    bed: null,
    rearSeat: false,
    view: { x: 0.05, y: 0.76, size: 2.1, wide: 1.32 },
  },
};
