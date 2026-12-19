import { useSyncExternalStore } from 'react';
import type { DiagnosticResult } from '@carcheck/obd-core';

import { preferences } from '@/preferences/preferences';

import { PURCHASE_CHECKS, type CheckAnswer, type PurchaseCheckId } from './purchaseReport';

/** Rascunho do laudo: sobrevive a ir verificar o carro e voltar, ou a fechar o app. */
export interface PurchaseDraft {
  /** Quando o laudo começou (registro; a verificação é ligada por `resultId`). */
  startedAt: number;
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
  /** Verificação ligada a este laudo (escolhida pelo comprador). */
  resultId: string | null;
}

const MAX_TEXT = 40;
const clean = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : '');

export function emptyDraft(now: number): PurchaseDraft {
  return {
    startedAt: now,
    make: '',
    model: '',
    year: '',
    odometer: '',
    answers: {},
    checkRequestedAt: null,
    resultId: null,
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
      if (a === 'GOOD' || a === 'BAD') answers[id] = a;
    }
    return {
      startedAt: raw.startedAt,
      make: clean(raw.make),
      model: clean(raw.model),
      year: clean(raw.year),
      odometer: clean(raw.odometer),
      answers,
      checkRequestedAt:
        typeof raw.checkRequestedAt === 'number' && Number.isFinite(raw.checkRequestedAt)
          ? raw.checkRequestedAt
          : null,
      resultId: typeof raw.resultId === 'string' ? raw.resultId.slice(0, 100) : null,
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
let cache: { json: string | null; draft: PurchaseDraft | null } | null = null;

function current(): PurchaseDraft | null {
  const json = preferences().get('purchase.draft');
  if (!cache || cache.json !== json) cache = { json, draft: parseDraft(json) };
  return cache.draft;
}

export function saveDraft(d: PurchaseDraft): void {
  preferences().set('purchase.draft', JSON.stringify(d));
  for (const l of listeners) l();
}

/** A verificação pode entrar neste laudo? Só se foi pedida pelo roteiro e terminou depois. */
export function canAttach(draft: PurchaseDraft | null, result: DiagnosticResult): boolean {
  return (
    draft !== null &&
    draft.checkRequestedAt !== null &&
    result.context?.purchaseRequestAt === draft.checkRequestedAt &&
    result.assessment.execution === 'COMPLETED' &&
    draft.resultId !== result.id
  );
}

/** Liga a verificação ao laudo e encerra o pedido (verificações seguintes não entram sozinhas). */
export function attachResult(draft: PurchaseDraft, resultId: string): void {
  saveDraft({ ...draft, resultId, checkRequestedAt: null });
}

export function clearDraft(): void {
  preferences().remove('purchase.draft');
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePurchaseDraft(): PurchaseDraft | null {
  return useSyncExternalStore(subscribe, current, current);
}
