import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/**
 * Código de acesso ao servidor RaioX Motor, o mesmo para IA, FIPE e histórico. Fica só no celular,
 * depois que o servidor o aceitou, e não entra na cópia de segurança. Não é a chave da OpenAI.
 */
const listeners = new Set<() => void>();

const current = (): string => preferences().get('ai.access') ?? '';

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function rememberAccessCode(code: string): void {
  if (code && code !== current()) {
    preferences().set('ai.access', code);
    for (const l of listeners) l();
  }
}

export function forgetAccessCode(): void {
  preferences().remove('ai.access');
  for (const l of listeners) l();
}

export function useSavedAccessCode(): string {
  return useSyncExternalStore(subscribe, current, current);
}
