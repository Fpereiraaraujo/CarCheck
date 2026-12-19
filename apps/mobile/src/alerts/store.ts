import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

import {
  forgetCar as forgetCarIn,
  markRead,
  parseState,
  setArchived,
} from './engine';
import type { Alert, AlertsState } from './types';

/**
 * Estado da central guardado no celular (chave `alerts`). O motor é puro; aqui só se guarda e
 * avisa as telas. Gravações em sequência (Ao vivo atualiza o valor a cada rodada) são agrupadas;
 * alerta novo e ação do usuário gravam na hora.
 */
const KEY = 'alerts' as const;
const SAVE_DELAY_MS = 5_000;

let state: AlertsState | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

export function getAlertsState(): AlertsState {
  state ??= parseState(preferences().get(KEY));
  return state;
}

function flush(): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (state) preferences().set(KEY, JSON.stringify(state));
}

/** Troca o estado. `urgent` grava já; senão grava em alguns segundos. */
export function commitAlertsState(next: AlertsState, urgent = false): void {
  if (next === getAlertsState()) return;
  state = next;
  if (urgent) flush();
  else timer ??= setTimeout(flush, SAVE_DELAY_MS);
  for (const l of listeners) l();
}

export function flushAlerts(): void {
  flush();
}

export function markAlertsRead(ids: readonly string[] | 'ALL', now: number): void {
  commitAlertsState(markRead(getAlertsState(), ids, now), true);
}

export function markAlertUnread(id: string): void {
  const s = getAlertsState();
  commitAlertsState(
    {
      ...s,
      alerts: s.alerts.map((a) => {
        if (a.id !== id) return a;
        const { readAt: _r, ...rest } = a;
        return rest;
      }),
    },
    true,
  );
}

export function archiveAlert(id: string, archived: boolean, now: number): void {
  commitAlertsState(setArchived(getAlertsState(), id, archived, now), true);
}

export function forgetCarAlerts(carId: string): void {
  commitAlertsState(forgetCarIn(getAlertsState(), carId), true);
}

/** Para testes: volta ao estado salvo (ou vazio). */
export function resetAlertsForTests(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  state = null;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useAlertsState(): AlertsState {
  return useSyncExternalStore(subscribe, getAlertsState, getAlertsState);
}

export function useAlert(id: string | undefined): Alert | null {
  const s = useAlertsState();
  return s.alerts.find((a) => a.id === id) ?? null;
}

/** Alertas que contam no sino: não lidos e não arquivados. */
export function unreadCount(s: AlertsState): number {
  return s.alerts.filter((a) => a.readAt === undefined && a.archivedAt === undefined).length;
}

/** Ativos e não arquivados, os mais sérios primeiro (resumo da Início). */
export function activeAlerts(s: AlertsState): Alert[] {
  const rank = { critical: 3, warning: 2, info: 1, success: 0 } as const;
  return s.alerts
    .filter(
      (a) =>
        a.status === 'active' &&
        a.archivedAt === undefined &&
        a.severity !== 'success' &&
        a.ruleId !== 'diagnostic.done',
    )
    .sort((a, b) => rank[b.severity] - rank[a.severity] || b.updatedAt - a.updatedAt);
}
