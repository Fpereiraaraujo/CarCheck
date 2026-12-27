import {
  DEFAULT_SHAPE,
  parseShape,
  QUALITIES,
  type Quality,
  type VehicleShape,
} from '@carcheck/car-xray';
import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/** Ajustes do Raio-X, só no celular. O formato é escolhido por carro da garagem. */
export interface XraySettings {
  quality: Quality;
  effects: boolean;
  /** Desenho simples no lugar do 3D. */
  flat: boolean;
  shapes: Record<string, VehicleShape>;
}

export const DEFAULT_SETTINGS: XraySettings = {
  quality: 'medium',
  effects: true,
  flat: false,
  shapes: {},
};

const KEY = 'xray.settings';
const listeners = new Set<() => void>();
let cache: { json: string | null; value: XraySettings } | null = null;

export function parseSettings(json: string | null): XraySettings {
  if (!json) return DEFAULT_SETTINGS;
  try {
    const raw = JSON.parse(json) as Partial<Record<keyof XraySettings, unknown>> | null;
    const shapes = raw?.shapes;
    return {
      quality: QUALITIES.find((q) => q === raw?.quality) ?? DEFAULT_SETTINGS.quality,
      effects: raw?.effects !== false,
      flat: raw?.flat === true,
      shapes:
        typeof shapes === 'object' && shapes !== null
          ? Object.fromEntries(Object.entries(shapes).map(([id, s]) => [id, parseShape(s)]))
          : {},
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function get(): XraySettings {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, value: parseSettings(json) };
  return cache.value;
}

export function updateXraySettings(patch: Partial<Omit<XraySettings, 'shapes'>>): void {
  write({ ...get(), ...patch });
}

export function setCarShape(carId: string, patch: Partial<VehicleShape>): void {
  const now = get();
  write({
    ...now,
    shapes: { ...now.shapes, [carId]: { ...(now.shapes[carId] ?? DEFAULT_SHAPE), ...patch } },
  });
}

/** Carro removido da garagem: some o formato de desenho dele. */
export function forgetCarShape(carId: string): void {
  const now = get();
  if (!now.shapes[carId]) return;
  const { [carId]: _removed, ...shapes } = now.shapes;
  write({ ...now, shapes });
}

function write(next: XraySettings): void {
  preferences().set(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useXraySettings = (): XraySettings => useSyncExternalStore(subscribe, get, get);
