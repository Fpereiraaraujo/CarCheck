import type { Trace } from '@carcheck/obd-core';

import { preferences } from '@/preferences/preferences';

/** Onde a sessão guarda a última gravação (sobrevive se o Android fechar o app no carro). */
export interface ConversationStore {
  save(trace: Trace): void;
  load(): Trace | null;
}

/** Lê sem confiar: só aceita o formato de trace com passos válidos. */
export function parseStoredTrace(json: string | null): Trace | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Partial<Trace>;
    if (raw.format !== 'carcheck-trace' || raw.version !== 1 || !Array.isArray(raw.steps))
      return null;
    if (!raw.device || typeof raw.device.name !== 'string') return null;
    const ok = raw.steps.every(
      (s) =>
        typeof s?.tx === 'string' &&
        Array.isArray(s.rx) &&
        s.rx.every((r) => typeof r?.afterMs === 'number' && typeof r.data === 'string'),
    );
    return ok ? (raw as Trace) : null;
  } catch {
    return null;
  }
}

export const preferencesConversationStore: ConversationStore = {
  save(trace) {
    try {
      preferences().set('conversation.last', JSON.stringify(trace));
    } catch {
      // Gravação é ajuda para análise: falha ao salvar não pode atrapalhar a leitura.
    }
  },
  load() {
    return parseStoredTrace(preferences().get('conversation.last'));
  },
};
