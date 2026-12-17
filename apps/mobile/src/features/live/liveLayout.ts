import { ALL_LIVE_READINGS, type LiveRequest } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/**
 * Personalização da lista de sensores do modo Avançado: fixados no topo e ordem escolhida.
 * Guardado por carro (id local da garagem; sem carro: 'default') e por versão do painel:
 * se a lista de sensores mudar de formato, a versão sobe e a personalização antiga é ignorada.
 */
export const LIVE_LAYOUT_VERSION = 1;
const KEY = 'live.layout' as const;
export const DEFAULT_LAYOUT_KEY = 'default';

export interface LiveLayout {
  order: LiveRequest[];
  pinned: LiveRequest[];
}

type Layouts = Record<string, LiveLayout>;

const isRequest = (v: unknown): v is LiveRequest =>
  typeof v === 'string' && (ALL_LIVE_READINGS as readonly string[]).includes(v);

export const DEFAULT_LAYOUT: LiveLayout = { order: [...ALL_LIVE_READINGS], pinned: [] };

/** Completa a ordem com sensores que faltarem (novos no app) e tira repetidos e desconhecidos. */
function normalize(order: unknown, pinned: unknown): LiveLayout {
  const seen = new Set<LiveRequest>();
  const ordered: LiveRequest[] = [];
  for (const r of Array.isArray(order) ? order : []) {
    if (isRequest(r) && !seen.has(r)) {
      seen.add(r);
      ordered.push(r);
    }
  }
  for (const r of ALL_LIVE_READINGS) if (!seen.has(r)) ordered.push(r);
  const pins = Array.isArray(pinned) ? pinned.filter(isRequest) : [];
  return { order: ordered, pinned: ordered.filter((r) => pins.includes(r)) };
}

export function parseLayouts(json: string | null): Layouts {
  if (!json) return {};
  try {
    const raw = JSON.parse(json) as { v?: unknown; layouts?: unknown };
    if (raw.v !== LIVE_LAYOUT_VERSION || typeof raw.layouts !== 'object' || !raw.layouts) {
      return {};
    }
    const out: Layouts = {};
    for (const [key, value] of Object.entries(raw.layouts as Record<string, unknown>)) {
      const v = (value ?? {}) as { order?: unknown; pinned?: unknown };
      out[key] = normalize(v.order, v.pinned);
    }
    return out;
  } catch {
    return {};
  }
}

/** Ordem de exibição: fixados primeiro (na ordem escolhida), depois os outros. */
export function arrangedSensors(layout: LiveLayout): LiveRequest[] {
  return [
    ...layout.order.filter((r) => layout.pinned.includes(r)),
    ...layout.order.filter((r) => !layout.pinned.includes(r)),
  ];
}

/** Sobe (-1) ou desce (+1) um sensor entre os do mesmo grupo (fixados ou não). */
export function moved(layout: LiveLayout, request: LiveRequest, delta: -1 | 1): LiveLayout {
  const shown = arrangedSensors(layout);
  const i = shown.indexOf(request);
  const j = i + delta;
  const target = shown[j];
  if (i < 0 || !target) return layout;
  if (layout.pinned.includes(request) !== layout.pinned.includes(target)) return layout;
  const next = [...shown];
  next[i] = target;
  next[j] = request;
  return { order: next, pinned: layout.pinned };
}

export function toggledPin(layout: LiveLayout, request: LiveRequest): LiveLayout {
  const pinned = layout.pinned.includes(request)
    ? layout.pinned.filter((r) => r !== request)
    : [...layout.pinned, request];
  return { order: layout.order, pinned: layout.order.filter((r) => pinned.includes(r)) };
}

const listeners = new Set<() => void>();
let cache: { json: string | null; layouts: Layouts } | null = null;

function current(): Layouts {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, layouts: parseLayouts(json) };
  return cache.layouts;
}

function save(layouts: Layouts): void {
  preferences().set(KEY, JSON.stringify({ v: LIVE_LAYOUT_VERSION, layouts }));
  for (const l of listeners) l();
}

export function getLayout(key: string): LiveLayout {
  return current()[key] ?? DEFAULT_LAYOUT;
}

export function togglePin(key: string, request: LiveRequest): void {
  save({ ...current(), [key]: toggledPin(getLayout(key), request) });
}

export function moveSensor(key: string, request: LiveRequest, delta: -1 | 1): void {
  const next = moved(getLayout(key), request, delta);
  if (next !== getLayout(key)) save({ ...current(), [key]: next });
}

export function resetLayout(key: string): void {
  const { [key]: _removed, ...rest } = current();
  save(rest);
}

/** Carro removido da garagem: some a personalização dele. */
export function forgetCarLayout(carId: string): void {
  if (current()[carId]) resetLayout(carId);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useLiveLayout(key: string): LiveLayout {
  const layouts = useSyncExternalStore(subscribe, current, current);
  return layouts[key] ?? DEFAULT_LAYOUT;
}
