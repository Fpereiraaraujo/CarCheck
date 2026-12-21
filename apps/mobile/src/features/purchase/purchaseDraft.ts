import { useSyncExternalStore } from 'react';
import type { DiagnosticResult } from '@carcheck/obd-core';

import { preferences } from '@/preferences/preferences';
import { HISTORY_SCHEMA, parseStoredResult } from '@/history/HistoryStore';

import { PURCHASE_CHECKS, type CheckAnswer, type PurchaseCheckId } from './purchaseReport';
import { parseFipeBinding, type FipeBinding } from './marketPrice';
import { parseVehicleHistory, type VehicleHistory } from './vehicleHistory';

export type PurchaseMode = 'HISTORY' | 'ELECTRONIC' | 'INTEGRATED';
export const MAX_PURCHASE_CANDIDATES = 20;

/** Rascunho do laudo: sobrevive a ir verificar o carro e voltar, ou a fechar o app. */
export interface PurchaseDraft {
  id: string;
  /** Quando o laudo começou (registro; a verificação é ligada por `resultId`). */
  startedAt: number;
  mode: PurchaseMode;
  nickname: string;
  plate: string;
  version: string;
  fuel: string;
  transmission: string;
  askingPrice: string;
  notes: string;
  fipe: FipeBinding | null;
  /** Histórico por placa (ADR 0022). Guarda só categorias e situação, nunca a placa nem nomes. */
  history: VehicleHistory | null;
  make: string;
  model: string;
  year: string;
  odometer: string;
  answers: Partial<Record<PurchaseCheckId, CheckAnswer>>;
  /**
   * Quando o comprador tocou em "Verificar este carro" no roteiro. Só uma verificação que
   * terminou depois disso pode ser ligada ao laudo (nunca a do próprio carro, feita depois).
   */
  checkRequestedAt: number | null;
  lastRequestAt: number | null;
  consentAt: number | null;
  /** Verificação ligada a este laudo (escolhida pelo comprador). */
  resultId: string | null;
  resultSnapshot: DiagnosticResult | null;
  pendingSnapshot: DiagnosticResult | null;
}

const MAX_TEXT = 40;
const clean = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : '');

export function emptyDraft(now: number): PurchaseDraft {
  return {
    id: `purchase-${now}`,
    startedAt: now,
    mode: 'ELECTRONIC',
    nickname: '',
    plate: '',
    version: '',
    fuel: '',
    transmission: '',
    askingPrice: '',
    notes: '',
    fipe: null,
    history: null,
    make: '',
    model: '',
    year: '',
    odometer: '',
    answers: {},
    checkRequestedAt: null,
    lastRequestAt: null,
    consentAt: null,
    resultId: null,
    resultSnapshot: null,
    pendingSnapshot: null,
  };
}

/** Lê o rascunho salvo sem confiar nele: campo estranho vira vazio. */
export function parseDraft(json: string | null): PurchaseDraft | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    if (typeof raw.startedAt !== 'number' || !Number.isFinite(raw.startedAt)) return null;
    const rawAnswers = (raw.answers ?? {}) as Record<string, unknown>;
    const answers: PurchaseDraft['answers'] = {};
    for (const id of PURCHASE_CHECKS) {
      const a = rawAnswers[id];
      if (a === 'GOOD' || a === 'BAD' || a === 'NA') answers[id] = a;
    }
    const id =
      typeof raw.id === 'string' && /^purchase-\d+$/.test(raw.id)
        ? raw.id
        : `purchase-${raw.startedAt}`;
    const resultId = typeof raw.resultId === 'string' ? raw.resultId.slice(0, 100) : null;
    const checkRequestedAt =
      typeof raw.checkRequestedAt === 'number' && Number.isFinite(raw.checkRequestedAt)
        ? raw.checkRequestedAt
        : null;
    const snapshot = (value: unknown) => {
      const parsed = value ? parseStoredResult(JSON.stringify(value), HISTORY_SCHEMA) : null;
      return parsed?.context?.purchaseRequestAt != null &&
        (parsed.context.purchaseCandidateId === id ||
          parsed.context.purchaseCandidateId === undefined)
        ? parsed
        : null;
    };
    const attached = snapshot(raw.resultSnapshot);
    const pending = snapshot(raw.pendingSnapshot);
    return {
      id,
      startedAt: raw.startedAt,
      mode: raw.mode === 'HISTORY' || raw.mode === 'INTEGRATED' ? raw.mode : 'ELECTRONIC',
      nickname: clean(raw.nickname),
      plate: clean(raw.plate).slice(0, 8),
      version: clean(raw.version),
      fuel: clean(raw.fuel),
      transmission: clean(raw.transmission),
      askingPrice: clean(raw.askingPrice).slice(0, 20),
      notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 500) : '',
      fipe: parseFipeBinding(raw.fipe),
      history: parseVehicleHistory(raw.history),
      make: clean(raw.make),
      model: clean(raw.model),
      year: clean(raw.year),
      odometer: clean(raw.odometer),
      answers,
      checkRequestedAt,
      lastRequestAt:
        typeof raw.lastRequestAt === 'number' && Number.isFinite(raw.lastRequestAt)
          ? raw.lastRequestAt
          : typeof raw.checkRequestedAt === 'number' && Number.isFinite(raw.checkRequestedAt)
            ? raw.checkRequestedAt
            : null,
      consentAt:
        typeof raw.consentAt === 'number' && Number.isFinite(raw.consentAt) ? raw.consentAt : null,
      resultId,
      resultSnapshot: attached?.id === resultId ? attached : null,
      pendingSnapshot: pending?.context?.purchaseRequestAt === checkRequestedAt ? pending : null,
    };
  } catch {
    return null;
  }
}

/** Quilometragem do painel: só dígitos (pontos são aceitos e ignorados), até 9.999.999. */
export function parseOdometer(text: string): number | null | 'INVALID' {
  const digits = text.replace(/\./g, '').trim();
  if (!digits) return null;
  if (!/^\d{1,7}$/.test(digits)) return 'INVALID';
  return Number(digits);
}

const listeners = new Set<() => void>();
interface Workspace {
  activeId: string | null;
  candidates: PurchaseDraft[];
  lastAt: number;
}
let cache: { json: string | null; legacy: string | null; workspace: Workspace } | null = null;

function workspace(): Workspace {
  const json = preferences().get('purchase.workspace');
  const legacy = preferences().get('purchase.draft');
  if (cache?.json === json && cache.legacy === legacy) return cache.workspace;
  const old = parseDraft(legacy);
  let parsed: Workspace = {
    activeId: old?.id ?? null,
    candidates: old ? [old] : [],
    lastAt: old?.lastRequestAt ?? old?.startedAt ?? 0,
  };
  if (json) {
    try {
      const raw = JSON.parse(json) as {
        activeId?: unknown;
        candidates?: unknown;
        lastAt?: unknown;
      };
      const candidates: PurchaseDraft[] = [];
      for (const item of Array.isArray(raw.candidates) ? raw.candidates : []) {
        const candidate = parseDraft(JSON.stringify(item));
        if (candidate && !candidates.some((existing) => existing.id === candidate.id))
          candidates.push(candidate);
      }
      parsed = {
        candidates: candidates.slice(0, MAX_PURCHASE_CANDIDATES),
        activeId: candidates.some((item) => item.id === raw.activeId)
          ? (raw.activeId as string)
          : null,
        lastAt: Math.max(
          typeof raw.lastAt === 'number' && Number.isFinite(raw.lastAt) ? raw.lastAt : 0,
          ...candidates.map((item) => item.lastRequestAt ?? item.startedAt),
        ),
      };
    } catch {
      // O rascunho legado continua disponível quando o novo formato não puder ser lido.
    }
  }
  cache = { json, legacy, workspace: parsed };
  return parsed;
}

function current(): PurchaseDraft | null {
  const data = workspace();
  return data.candidates.find((item) => item.id === data.activeId) ?? null;
}

function write(data: Workspace): void {
  preferences().set('purchase.workspace', JSON.stringify(data));
  for (const l of listeners) l();
}

export function saveDraft(d: PurchaseDraft): void {
  const existing = workspace();
  const candidates = existing.candidates.map((item) => (item.id === d.id ? d : item));
  if (!candidates.some((item) => item.id === d.id)) {
    if (candidates.length >= MAX_PURCHASE_CANDIDATES) return;
    candidates.unshift(d);
  }
  write({
    activeId: existing.activeId ?? d.id,
    candidates,
    lastAt: Math.max(existing.lastAt, d.lastRequestAt ?? d.startedAt),
  });
}

export function updatePurchaseDraft(id: string, patch: Partial<PurchaseDraft>): void {
  const existing = workspace().candidates.find((item) => item.id === id);
  if (existing)
    saveDraft({ ...existing, ...patch, id: existing.id, startedAt: existing.startedAt });
}

export function createPurchaseCandidate(now: number): PurchaseDraft | null {
  const existing = workspace();
  if (existing.candidates.length >= MAX_PURCHASE_CANDIDATES) return null;
  const draft = emptyDraft(Math.max(now, existing.lastAt + 1));
  write({
    activeId: draft.id,
    candidates: [draft, ...existing.candidates],
    lastAt: draft.startedAt,
  });
  return draft;
}

export function selectPurchaseCandidate(id: string): void {
  const existing = workspace();
  if (existing.candidates.some((item) => item.id === id)) write({ ...existing, activeId: id });
}

export function nextPurchaseRequestAt(now: number): number {
  return Math.max(now, workspace().lastAt + 1);
}

export function validPlate(plate: string): boolean {
  const normalized = normalizePlate(plate);
  return !normalized || /^[A-Z]{3}\d{4}$|^[A-Z]{3}\d[A-Z]\d{2}$/.test(normalized);
}

export function normalizePlate(plate: string): string {
  return plate.trim().toUpperCase().replace(/[ -]/g, '');
}

/** A verificação pode entrar neste laudo? Só se foi pedida pelo roteiro e terminou depois. */
export function canAttach(draft: PurchaseDraft | null, result: DiagnosticResult): boolean {
  return (
    draft !== null &&
    draft.checkRequestedAt !== null &&
    result.context?.purchaseRequestAt === draft.checkRequestedAt &&
    (result.context.purchaseCandidateId === undefined ||
      result.context.purchaseCandidateId === draft.id) &&
    (result.assessment.execution !== 'CANCELLED' ||
      result.queries.some((q) => q.status === 'ANSWERED' || q.status === 'PARTIAL')) &&
    draft.resultId !== result.id
  );
}

/** Liga a verificação ao laudo e encerra o pedido (verificações seguintes não entram sozinhas). */
export function attachResult(
  draft: PurchaseDraft,
  resultId: string,
  result?: DiagnosticResult,
): void {
  const latest = workspace().candidates.find((item) => item.id === draft.id);
  if (!latest) return;
  const snapshot =
    result ?? (latest.pendingSnapshot?.id === resultId ? latest.pendingSnapshot : null);
  if (!snapshot || snapshot.id !== resultId || !canAttach(latest, snapshot)) return;
  updatePurchaseDraft(latest.id, {
    resultId,
    resultSnapshot: snapshot,
    pendingSnapshot: null,
    checkRequestedAt: null,
  });
}

/** O candidato conserva a leitura mesmo quando o histórico comum atinge seu limite. */
export function rememberPurchaseResult(result: DiagnosticResult): void {
  const id = result.context?.purchaseCandidateId;
  if (!id) return;
  const draft = workspace().candidates.find((item) => item.id === id);
  if (draft && canAttach(draft, result)) updatePurchaseDraft(id, { pendingSnapshot: result });
}

export function clearDraft(): void {
  const existing = workspace();
  const candidates = existing.candidates.filter((item) => item.id !== existing.activeId);
  write({ activeId: candidates[0]?.id ?? null, candidates, lastAt: existing.lastAt });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePurchaseDraft(): PurchaseDraft | null {
  return useSyncExternalStore(subscribe, current, current);
}

export function usePurchaseCandidates(): readonly PurchaseDraft[] {
  return useSyncExternalStore(subscribe, workspace, workspace).candidates;
}
