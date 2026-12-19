import { ALL_LIVE_READINGS, type LiveRequest } from '@carcheck/obd-core';
import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/**
 * Limites de aviso escolhidos pelo usuário, por carro e por sensor ("avisar acima de 100 °C").
 * Guardados por carro (id da garagem; sem carro: 'default'), como a personalização do painel.
 * O app não sugere limite "normal": quem escolhe é o usuário (CLAUDE.md, sem julgar sozinho).
 */
const KEY = 'live.alerts' as const;
export const ALERT_RULES_VERSION = 1;

export interface AlertRule {
  above?: number;
  below?: number;
}

export type AlertRules = Partial<Record<LiveRequest, AlertRule>>;
type AllRules = Record<string, AlertRules>;

const isRequest = (v: unknown): v is LiveRequest =>
  typeof v === 'string' && (ALL_LIVE_READINGS as readonly string[]).includes(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Regra válida ou null (sem limite, ou "acima" menor/igual a "abaixo", que dispararia sempre). */
export function normalizeRule(rule: { above?: unknown; below?: unknown }): AlertRule | null {
  const out: AlertRule = {};
  if (isNum(rule.above)) out.above = rule.above;
  if (isNum(rule.below)) out.below = rule.below;
  if (out.above === undefined && out.below === undefined) return null;
  if (out.above !== undefined && out.below !== undefined && out.above <= out.below) return null;
  return out;
}

export function parseAlertRules(json: string | null): AllRules {
  if (!json) return {};
  try {
    const raw = JSON.parse(json) as { v?: unknown; cars?: unknown };
    if (raw.v !== ALERT_RULES_VERSION || typeof raw.cars !== 'object' || !raw.cars) return {};
    const out: AllRules = {};
    for (const [car, value] of Object.entries(raw.cars as Record<string, unknown>)) {
      if (typeof value !== 'object' || !value) continue;
      const rules: AlertRules = {};
      for (const [sensor, rule] of Object.entries(value as Record<string, unknown>)) {
        if (!isRequest(sensor) || typeof rule !== 'object' || !rule) continue;
        const r = normalizeRule(rule as AlertRule);
        if (r) rules[sensor] = r;
      }
      if (Object.keys(rules).length) out[car] = rules;
    }
    return out;
  } catch {
    return {};
  }
}

/** Texto digitado ("100", "13,2", "-5") vira número; vazio = sem limite; inválido = undefined. */
export function parseLimit(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^[-\u2212]?\d+([.,]\d+)?$/.test(t)) return undefined;
  const n = Number(t.replace('\u2212', '-').replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

const listeners = new Set<() => void>();
let cache: { json: string | null; rules: AllRules } | null = null;

function current(): AllRules {
  const json = preferences().get(KEY);
  if (!cache || cache.json !== json) cache = { json, rules: parseAlertRules(json) };
  return cache.rules;
}

function save(rules: AllRules): void {
  preferences().set(KEY, JSON.stringify({ v: ALERT_RULES_VERSION, cars: rules }));
  for (const l of listeners) l();
}

const EMPTY: AlertRules = {};

export function getAlertRules(carKey: string): AlertRules {
  return current()[carKey] ?? EMPTY;
}

/** Grava (ou apaga, com null) o limite de um sensor deste carro. */
export function setAlertRule(carKey: string, sensor: LiveRequest, rule: AlertRule | null): void {
  const all = current();
  const { [sensor]: _old, ...others } = all[carKey] ?? {};
  const valid = rule ? normalizeRule(rule) : null;
  const next: AlertRules = valid ? { ...others, [sensor]: valid } : others;
  const { [carKey]: _car, ...rest } = all;
  save(Object.keys(next).length ? { ...rest, [carKey]: next } : rest);
}

/** Carro removido da garagem: somem os limites dele. */
export function forgetCarAlertRules(carId: string): void {
  const { [carId]: removed, ...rest } = current();
  if (removed) save(rest);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useAlertRules(carKey: string): AlertRules {
  const all = useSyncExternalStore(subscribe, current, current);
  return all[carKey] ?? EMPTY;
}
