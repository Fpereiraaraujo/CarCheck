import type { Reading } from '@carcheck/obd-core';

import { formatNumber, unitLabel } from './format';

/**
 * Número e unidade separados, para os blocos de 3 (número grande, unidade embaixo).
 * Sem leitura válida: "—" (nunca zero) e a unidade de reserva.
 */
export function readingParts(
  r: Reading<number> | undefined,
  fallbackUnit: string,
): { value: string; unit: string; available: boolean; stale: boolean } {
  if (r?.status === 'OK')
    return {
      value: formatNumber(r.value, r.unit),
      unit: unitLabel(r.unit),
      available: true,
      stale: false,
    };
  if (r?.status === 'STALE')
    return {
      value: formatNumber(r.lastValue, r.unit),
      unit: unitLabel(r.unit),
      available: true,
      stale: true,
    };
  return { value: '—', unit: fallbackUnit, available: false, stale: false };
}
