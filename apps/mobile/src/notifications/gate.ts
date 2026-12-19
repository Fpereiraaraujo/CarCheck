import type { AlertSeverity } from '@/alerts/types';

/**
 * Último filtro antes da barra do Android (ADR 0019). O motor da central já faz a espera por
 * leituras seguidas (debounce), a histerese, um alerta por assunto (deduplicação) e o intervalo
 * mínimo para o mesmo assunto (cooldown). Aqui entra o limite geral: no máximo MAX_PER_WINDOW
 * notificações em WINDOW_MS, para um carro com vários problemas ao mesmo tempo não encher a
 * barra enquanto a pessoa dirige. Crítico sempre passa. O que não passa fica só na central.
 */
export const WINDOW_MS = 10 * 60_000;
export const MAX_PER_WINDOW = 3;

export interface GateState {
  sent: number[];
}

export const EMPTY_GATE: GateState = { sent: [] };

export function gateAllows(
  state: GateState,
  severity: AlertSeverity,
  now: number,
): { allowed: boolean; state: GateState } {
  const recent = state.sent.filter((t) => now - t < WINDOW_MS && t <= now);
  if (severity !== 'critical' && recent.length >= MAX_PER_WINDOW)
    return { allowed: false, state: { sent: recent } };
  return { allowed: true, state: { sent: [...recent, now] } };
}
