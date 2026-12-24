import type { LiveExtraRequest, LiveRequest } from '@carcheck/obd-core';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { extrasIn } from './liveSupport';
import type { ObdService } from './ObdService';

/**
 * Quantas telas em foco querem o Ao vivo lendo, por serviço. Ao abrir o detalhe do sensor por
 * cima da aba, o foco da tela nova chega antes da saída da aba: sem a contagem, a saída da aba
 * parava a leitura que a tela nova tinha acabado de pedir (visto no emulador).
 */
const holders = new WeakMap<ObdService, number>();

export function acquireLive(service: ObdService): () => void {
  const n = holders.get(service) ?? 0;
  holders.set(service, n + 1);
  // Sempre pede: outra leitura pode ter parado o Ao vivo com a tela de baixo ainda contando.
  // Se já está lendo, não muda nada.
  service.startLive();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = Math.max(0, (holders.get(service) ?? 1) - 1);
    holders.set(service, left);
    if (left === 0) service.stopLive();
  };
}

/** Lê ao vivo enquanto a tela está em foco (e `enabled`); para quando nenhuma tela quer mais. */
export function useLiveWhileFocused(service: ObdService, enabled = true): void {
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      return acquireLive(service);
    }, [service, enabled]),
  );
}

/**
 * Diz ao serviço quais sensores extras (ADR 0010) esta tela mostra, enquanto ela está em foco.
 * Só eles entram no rodízio do scanner.
 */
export function useLiveExtrasWhileFocused(
  service: ObdService,
  requests: readonly LiveRequest[],
): void {
  const key = extrasIn(requests).join(',');
  useFocusEffect(
    useCallback(() => {
      service.setLiveExtras(key ? (key.split(',') as LiveExtraRequest[]) : []);
    }, [service, key]),
  );
}
