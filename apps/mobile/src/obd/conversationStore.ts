import { MAX_TRACE_STEPS, MAX_RX_CHARS_PER_STEP, type Trace } from '@carcheck/obd-core';

import { preferences } from '@/preferences/preferences';

/** Onde a sessão guarda a última gravação (sobrevive se o Android fechar o app no carro). */
export interface ConversationStore {
  save(trace: Trace): void;
  load(): Trace | null;
}

/** Lê sem confiar: só aceita o formato de trace com passos válidos. */
export function parseStoredTrace(json: string | null): Trace | null {
  if (!json || json.length > MAX_TRACE_STEPS * (MAX_RX_CHARS_PER_STEP * 3 + 512)) return null;
  try {
    const raw = JSON.parse(json) as Partial<Trace>;
    if (raw.format !== 'carcheck-trace' || raw.version !== 1 || !Array.isArray(raw.steps))
      return null;
    if (!raw.device || typeof raw.device.name !== 'string' || raw.steps.length > MAX_TRACE_STEPS)
      return null;
    const ok = raw.steps.every(
      (step) =>
        typeof step?.tx === 'string' &&
        step.tx.length <= 16 &&
        Array.isArray(step.rx) &&
        step.rx.length <= MAX_RX_CHARS_PER_STEP &&
        step.rx.every(
          (r) => Number.isFinite(r?.afterMs) && r.afterMs >= 0 && typeof r.data === 'string',
        ) &&
        step.rx.reduce((sum, r) => sum + r.data.length, 0) <= MAX_RX_CHARS_PER_STEP,
    );
    if (!ok || (raw.origin !== undefined && !['SIMULATED', 'REPLAY', 'REAL'].includes(raw.origin)))
      return null;
    return {
      format: 'carcheck-trace',
      version: 1,
      device: { id: 'scanner', name: 'scanner' },
      note:
        typeof raw.note === 'string' && /^Gravação do CarCheck \d{4}-\d{2}-\d{2}$/.test(raw.note)
          ? raw.note
          : 'Gravação técnica',
      ...(raw.origin === undefined ? {} : { origin: raw.origin }),
      steps: raw.steps.map((step) => ({
        tx: step.tx,
        rx: step.rx.map((r) => ({ afterMs: r.afterMs, data: r.data })),
      })),
    };
  } catch {
    return null;
  }
}

export const preferencesConversationStore: ConversationStore = {
  save(trace) {
    try {
      const safe = parseStoredTrace(JSON.stringify(trace));
      if (safe) preferences().set('conversation.last', JSON.stringify(safe));
    } catch {
      // Gravação é ajuda para análise: falha ao salvar não pode atrapalhar a leitura.
    }
  },
  load() {
    return parseStoredTrace(preferences().get('conversation.last'));
  },
};
