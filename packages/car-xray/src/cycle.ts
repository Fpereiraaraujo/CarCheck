import type { CylinderCount } from './vehicle';

/**
 * Matemática de um motor 4 tempos com 3 ou 4 cilindros em linha.
 * Um ciclo são duas voltas do virabrequim (720°); cada cilindro queima uma vez por ciclo.
 */
export const CYCLE = 4 * Math.PI;

/** Ordens de queima mais comuns: 1-3-4-2 em quatro cilindros, 1-2-3 em três. */
export const FIRING_ORDERS: Record<CylinderCount, readonly number[]> = {
  3: [1, 2, 3],
  4: [1, 3, 4, 2],
};

/** Medidas reais de um 1.6 desta família, em metros: curso de 85,4 mm. */
export const CRANK_RADIUS = 0.0427;
export const ROD_LENGTH = 0.135;

/** Movimento mostrado 20 vezes mais devagar: a 800 rpm o olho não acompanharia. */
export const SLOW_MOTION = 20;
/** Marcha lenta usada só como ilustração quando não há leitura de rotação. */
export const ILLUSTRATIVE_RPM = 750;

export type Stroke = 'POWER' | 'EXHAUST' | 'INTAKE' | 'COMPRESSION';

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Ângulo dentro do ciclo do cilindro: 0 = ponto morto superior no início da queima. */
export function cylinderAngle(cylinder: number, crank: number, count: CylinderCount = 4): number {
  return mod(crank - firingAngle(cylinder, count), CYCLE);
}

/** Quanto o virabrequim gira, desde a queima do cilindro 1, até a deste. */
export function firingAngle(cylinder: number, count: CylinderCount): number {
  return (FIRING_ORDERS[count].indexOf(cylinder) * CYCLE) / count;
}

export function strokeOf(angle: number): Stroke {
  const quarter = Math.floor(mod(angle, CYCLE) / Math.PI);
  return (['POWER', 'EXHAUST', 'INTAKE', 'COMPRESSION'] as const)[quarter] ?? 'POWER';
}

/** Altura do pino do pistão acima do eixo do virabrequim. */
export function pistonHeight(angle: number): number {
  const s = CRANK_RADIUS * Math.sin(angle);
  return CRANK_RADIUS * Math.cos(angle) + Math.sqrt(ROD_LENGTH ** 2 - s ** 2);
}

/** Abertura da válvula (0 a 1) durante o tempo em que ela abre. */
export function valveLift(angle: number, stroke: 'INTAKE' | 'EXHAUST'): number {
  const start = stroke === 'EXHAUST' ? Math.PI : 2 * Math.PI;
  const t = (mod(angle, CYCLE) - start) / Math.PI;
  return t > 0 && t < 1 ? Math.sin(t * Math.PI) ** 2 : 0;
}

/** Voltas por segundo mostradas na tela. */
export function shownTurnsPerSecond(rpm: number | null): number {
  return Math.max(0, rpm ?? ILLUSTRATIVE_RPM) / 60 / SLOW_MOTION;
}
