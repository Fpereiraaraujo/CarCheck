import { useSyncExternalStore } from 'react';

import { addMonths, calendarDays, type DueStatus } from '@/maintenance/maintenance';
import { preferences } from '@/preferences/preferences';

/**
 * Vencimentos do carro: IPVA, licenciamento e seguro. Só a data, informada pela pessoa: nada de
 * número de documento, placa ou renavam (LGPD). O app não sabe o calendário do estado e não chuta.
 */
export const CAR_DOCUMENTS = ['IPVA', 'LICENSING', 'INSURANCE'] as const;
export type CarDocumentId = (typeof CAR_DOCUMENTS)[number];

/** Vencimento de cada documento do carro (ausente = não informado). */
export type CarDocuments = Partial<Record<CarDocumentId, number>>;
export type DocumentsData = Record<string, CarDocuments>;

export interface DocumentStatus {
  document: CarDocumentId;
  status: DueStatus;
  dueAt: number | null;
  /** Dias de calendário que faltam (negativo = passou). */
  remainingDays: number | null;
}

const isDocument = (v: string): v is CarDocumentId =>
  (CAR_DOCUMENTS as readonly string[]).includes(v);

/** Vencer hoje ainda não é atrasado. Sem data informada, UNKNOWN. */
export function documentStatus(
  data: CarDocuments | undefined,
  now: number,
  soonDays: number,
): DocumentStatus[] {
  return CAR_DOCUMENTS.map((document) => {
    const dueAt = data?.[document] ?? null;
    if (dueAt === null) return { document, status: 'UNKNOWN', dueAt, remainingDays: null };
    const remainingDays = calendarDays(now, dueAt);
    const status = remainingDays < 0 ? 'OVERDUE' : remainingDays <= soonDays ? 'SOON' : 'OK';
    return { document, status, dueAt, remainingDays };
  });
}

/** Pago ou renovado: mesma data no próximo ano que ainda não passou. */
export function nextYear(dueAt: number, now: number): number {
  let years = 1;
  while (addMonths(dueAt, 12 * years) <= now) years++;
  return addMonths(dueAt, 12 * years);
}

/** Lê o que está salvo sem confiar: documento ou data estranhos são descartados. */
export function parseDocuments(json: string | null): DocumentsData {
  if (!json) return {};
  try {
    const raw = JSON.parse(json) as unknown;
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
    const out: DocumentsData = {};
    for (const [carId, value] of Object.entries(raw)) {
      if (typeof value !== 'object' || value === null) continue;
      const car: CarDocuments = {};
      for (const [id, at] of Object.entries(value as Record<string, unknown>))
        if (isDocument(id) && typeof at === 'number' && Number.isFinite(at) && at > 0) car[id] = at;
      if (Object.keys(car).length) out[carId] = car;
    }
    return out;
  } catch {
    return {};
  }
}

const KEY = 'documents' as const;
const listeners = new Set<() => void>();
let cache: { json: string | null; data: DocumentsData } | null = null;

export function getDocuments(): DocumentsData {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, data: parseDocuments(json) };
  return cache.data;
}

function write(data: DocumentsData): void {
  preferences().set(KEY, JSON.stringify(data));
  for (const l of listeners) l();
}

/** Grava o vencimento (null = deixar de acompanhar). */
export function setDocumentDue(carId: string, document: CarDocumentId, dueAt: number | null): void {
  const { [carId]: car = {}, ...others } = getDocuments();
  const { [document]: _old, ...rest } = car;
  const next: CarDocuments = dueAt === null ? rest : { ...rest, [document]: dueAt };
  write(Object.keys(next).length ? { ...others, [carId]: next } : others);
}

/** Carro removido da garagem: os vencimentos dele também saem. */
export function forgetCarDocuments(carId: string): void {
  const { [carId]: removed, ...rest } = getDocuments();
  if (removed) write(rest);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useDocuments(): DocumentsData {
  return useSyncExternalStore(subscribe, getDocuments, getDocuments);
}
