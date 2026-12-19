import { useSyncExternalStore } from 'react';

import { SEVERITY_RANK, type Alert } from './types';

/**
 * Fila dos avisos dentro do app: um por vez (nunca empilha), o mais sério primeiro. Avisos do
 * mesmo assunto se substituem.
 */
let queue: Alert[] = [];
const listeners = new Set<() => void>();
const MAX_QUEUE = 20;

function emit() {
  for (const l of listeners) l();
}

export function enqueueBanners(alerts: readonly Alert[]): void {
  if (!alerts.length) return;
  const keys = new Set(alerts.map((a) => a.key));
  queue = [...queue.filter((a) => !keys.has(a.key)), ...alerts]
    .sort(
      (a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || b.updatedAt - a.updatedAt,
    )
    .slice(0, MAX_QUEUE);
  emit();
}

export function dismissBanner(id: string): void {
  const next = queue.filter((a) => a.id !== id);
  if (next.length !== queue.length) {
    queue = next;
    emit();
  }
}

export function clearBanners(): void {
  queue = [];
  emit();
}

const get = () => queue;

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useBannerQueue(): Alert[] {
  return useSyncExternalStore(subscribe, get, get);
}
