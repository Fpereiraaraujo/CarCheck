import { LIVE_MAX_SPEED_KMH } from '@carcheck/obd-core';

import type { LiveState } from './ObdService';

/**
 * Se o carro anda, pela velocidade do Ao vivo (ADR 0025). Os números continuam na tela, mas o
 * que pede atenção (conversa com a IA, girar o 3D, abrir peças) espera o carro parar.
 * UNKNOWN: sem velocidade atual não dá para dizer que está parado.
 */
export type Motion = 'MOVING' | 'STOPPED' | 'UNKNOWN';

export function liveMotion(live: LiveState): Motion {
  if (live.status !== 'RUNNING') return 'UNKNOWN';
  const speed = live.snapshot?.readings.VEHICLE_SPEED;
  if (speed?.status === 'OK') return speed.value > LIVE_MAX_SPEED_KMH ? 'MOVING' : 'STOPPED';
  // Velocidade antiga só serve para continuar achando que anda, nunca para dizer que parou.
  if (speed?.status === 'STALE' && speed.lastValue > LIVE_MAX_SPEED_KMH) return 'MOVING';
  return 'UNKNOWN';
}
