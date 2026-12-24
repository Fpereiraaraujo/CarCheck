import { CHARGING_VOLTS } from '@carcheck/obd-core';

/**
 * O que dá para dizer do carro agora, com rotação, velocidade e tensão lidas na hora. Rotação 0
 * com a bateria carregando não é "motor desligado": pode ser híbrido ou Start-Stop.
 */
export type CarPower = 'MOVING' | 'ENGINE_ON' | 'READY_TO_DRIVE' | 'ENGINE_OFF' | 'UNKNOWN';

export function carPower(r: {
  rpm: number | undefined;
  speedKmh: number | undefined;
  volts: number | null;
}): CarPower {
  if (r.speedKmh !== undefined && r.speedKmh > 0) return 'MOVING';
  if (r.rpm !== undefined && r.rpm > 0) return 'ENGINE_ON';
  if (r.rpm === undefined || r.speedKmh === undefined) return 'UNKNOWN';
  if (r.volts !== null && r.volts >= CHARGING_VOLTS) return 'READY_TO_DRIVE';
  return 'ENGINE_OFF';
}
