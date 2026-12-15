import { useSyncExternalStore } from 'react';

import { preferences } from './preferences';

/** Tema escolhido pelo usuário. Padrão: escuro, a cara da marca. */
export type Appearance = 'dark' | 'light' | 'system';
export const APPEARANCES: readonly Appearance[] = ['dark', 'light', 'system'];
export const DEFAULT_APPEARANCE: Appearance = 'dark';

const listeners = new Set<() => void>();

function current(): Appearance {
  const stored = preferences().get('appearance');
  return APPEARANCES.includes(stored as Appearance) ? (stored as Appearance) : DEFAULT_APPEARANCE;
}

export function setAppearance(a: Appearance): void {
  preferences().set('appearance', a);
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, current, current);
}
