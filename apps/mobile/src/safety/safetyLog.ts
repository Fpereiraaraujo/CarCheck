import type { ConnectionErrorCode, ConnectionState, DataOrigin } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/**
 * Registro das vezes em que o app parou de conversar com o carro por proteção ou queda
 * (ADR 0026). Só no celular: horário, motivo e origem, sem código de falha nem nome de aparelho.
 */
export type SafetyEventKind =
  | Extract<
      ConnectionErrorCode,
      'VEHICLE_OFF' | 'BUS_FAULT' | 'ADAPTER_RESET' | 'ADAPTER_NOT_RESPONDING' | 'CONNECTION_LOST'
    >
  /** O app ficou em segundo plano sem nada para ler e fechou o Bluetooth. */
  | 'IDLE_CLOSED'
  /** Muito tempo sem sinal de motor ligado, com o app na tela ou fora dela. */
  | 'ENGINE_OFF_CLOSED';

export interface SafetyEvent {
  at: number;
  kind: SafetyEventKind;
  origin: DataOrigin;
}

export const MAX_SAFETY_EVENTS = 20;
const KINDS: readonly SafetyEventKind[] = [
  'VEHICLE_OFF',
  'BUS_FAULT',
  'ADAPTER_RESET',
  'ADAPTER_NOT_RESPONDING',
  'CONNECTION_LOST',
  'IDLE_CLOSED',
  'ENGINE_OFF_CLOSED',
];
const ORIGINS: readonly DataOrigin[] = ['SIMULATED', 'REPLAY', 'REAL'];

export function parseSafetyLog(json: string | null): SafetyEvent[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    return (raw as unknown[])
      .filter((item): item is SafetyEvent => {
        if (!item || typeof item !== 'object') return false;
        const v = item as Record<string, unknown>;
        return (
          typeof v.at === 'number' &&
          Number.isFinite(v.at) &&
          KINDS.includes(v.kind as SafetyEventKind) &&
          ORIGINS.includes(v.origin as DataOrigin)
        );
      })
      .map(({ at, kind, origin }) => ({ at, kind, origin }))
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_SAFETY_EVENTS);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; events: SafetyEvent[] } | null = null;

export function getSafetyLog(): SafetyEvent[] {
  const json = preferences().get('safety.log');
  if (!cache || cache.json !== json) cache = { json, events: parseSafetyLog(json) };
  return cache.events;
}

export function recordSafetyEvent(event: SafetyEvent): void {
  const next = [event, ...getSafetyLog()].slice(0, MAX_SAFETY_EVENTS);
  preferences().set('safety.log', JSON.stringify(next));
  for (const l of listeners) l();
}

/**
 * Motivo a registrar quando uma conexão pronta termina em erro. Falha ao conectar (ex.: scanner
 * fora da tomada) não é interrupção: devolve null.
 */
export function interruptionOf(
  before: ConnectionState,
  after: ConnectionState,
): SafetyEventKind | null {
  if (before.step !== 'READY' || after.step !== 'ERROR') return null;
  const kind = after.code as SafetyEventKind;
  return KINDS.includes(kind) ? kind : 'CONNECTION_LOST';
}

export const UNSTABLE_WINDOW_MS = 7 * 86_400_000;
export const UNSTABLE_COUNT = 3;

/**
 * O scanner reinicia, trava ou a rede do carro dá erro várias vezes na mesma semana: sinal de mau
 * contato ou aparelho ruim. Conexão perdida não conta: é o que acontece ao sair de perto do carro
 * ou tirar o scanner. Simulação também não.
 */
export function unstableScanner(events: readonly SafetyEvent[], now: number): boolean {
  const drops = events.filter(
    (e) =>
      e.origin === 'REAL' &&
      now - e.at <= UNSTABLE_WINDOW_MS &&
      (e.kind === 'ADAPTER_RESET' || e.kind === 'ADAPTER_NOT_RESPONDING' || e.kind === 'BUS_FAULT'),
  );
  return drops.length >= UNSTABLE_COUNT;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useSafetyLog(): SafetyEvent[] {
  return useSyncExternalStore(subscribe, getSafetyLog, getSafetyLog);
}
