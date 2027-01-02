import type { LiveSnapshot } from '@carcheck/obd-core';

type Listener = (snapshot: LiveSnapshot) => void;
const listeners = new Set<Listener>();

/** O monitoramento lê temperatura, tensão e tanque; a viagem em curso aproveita (ADR 0034). */
export function publishReadings(snapshot: LiveSnapshot): void {
  for (const l of listeners) l(snapshot);
}

export function subscribeReadings(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
