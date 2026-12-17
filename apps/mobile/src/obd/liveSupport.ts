import {
  ALL_LIVE_READINGS,
  LIVE_EXTRA_READINGS,
  type LiveExtraRequest,
  type LiveRequest,
  type LiveSnapshot,
} from '@carcheck/obd-core';

import type { ObdViewState } from './ObdService';

export const isLiveExtra = (r: LiveRequest): r is LiveExtraRequest =>
  (LIVE_EXTRA_READINGS as readonly string[]).includes(r);

/**
 * Sensores que fazem sentido mostrar: os 6 de base sempre (sem suporte aparecem marcados);
 * os extras (ADR 0010) só se o carro declarou suporte nesta conexão ou se já há leitura deles.
 * Nada de cartão vazio para sensor que o carro não tem.
 */
export function shownLiveSensors(
  state: ObdViewState,
  snapshot: LiveSnapshot | null,
  list: readonly LiveRequest[] = ALL_LIVE_READINGS,
): LiveRequest[] {
  const supported =
    state.connection.step === 'READY' ? state.connection.capabilities.supportedRequests : null;
  return list.filter((r) => {
    if (!isLiveExtra(r)) return true;
    if (supported) return supported.includes(r);
    const reading = snapshot?.readings[r];
    return reading !== undefined && reading.status !== 'UNSUPPORTED';
  });
}

export function extrasIn(list: readonly LiveRequest[]): LiveExtraRequest[] {
  return list.filter(isLiveExtra);
}
