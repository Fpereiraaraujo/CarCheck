import { useSyncExternalStore } from 'react';

import { preferences } from '@/preferences/preferences';

/**
 * Luzes do painel que a pessoa vê acesas com o motor ligado. O scanner genérico (OBD2) só lê
 * motor e emissões: airbag, ABS e outras centrais não chegam até o app. Por isso a pessoa marca
 * o que vê, e o resultado avisa. Origem: informado pela pessoa (nunca lido do carro).
 */
export const DASHBOARD_LIGHTS = [
  'AIRBAG',
  'BRAKE',
  'OIL',
  'TEMPERATURE',
  'BATTERY',
  'ENGINE',
  'ABS',
  'STEERING',
  'TIRES',
] as const;

export type DashboardLight = (typeof DASHBOARD_LIGHTS)[number];

/** Vermelhas no painel: pedem atenção imediata. As demais (amarelas) pedem oficina logo. */
export const SERIOUS_LIGHTS: ReadonlySet<DashboardLight> = new Set([
  'AIRBAG',
  'BRAKE',
  'OIL',
  'TEMPERATURE',
  'BATTERY',
]);

export interface LightsAnswer {
  /** Vazio = a pessoa confirmou que nenhuma luz estava acesa. */
  lights: DashboardLight[];
  at: number;
}

/** Respostas por verificação (id do resultado). As mais antigas saem depois deste limite. */
export const MAX_ANSWERS = 100;

type Answers = Record<string, LightsAnswer>;

/** Lê o que foi salvo sem confiar: luz desconhecida é descartada, entrada estranha some. */
export function parseAnswers(json: string | null): Answers {
  if (!json) return {};
  try {
    const raw = JSON.parse(json) as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Answers = {};
    for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
      if (id.length > 100 || !value || typeof value !== 'object') continue;
      const v = value as { lights?: unknown; at?: unknown };
      if (typeof v.at !== 'number' || !Number.isFinite(v.at) || !Array.isArray(v.lights)) continue;
      const lights = DASHBOARD_LIGHTS.filter((l) => (v.lights as unknown[]).includes(l));
      out[id] = { lights, at: v.at };
    }
    return out;
  } catch {
    return {};
  }
}

const listeners = new Set<() => void>();
let cache: { json: string | null; answers: Answers } | null = null;

function current(): Answers {
  const json = preferences().get('dashboard.lights');
  if (!cache || cache.json !== json) cache = { json, answers: parseAnswers(json) };
  return cache.answers;
}

function save(answers: Answers): void {
  const kept = Object.entries(answers)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, MAX_ANSWERS);
  preferences().set('dashboard.lights', JSON.stringify(Object.fromEntries(kept)));
  for (const l of listeners) l();
}

export function getLights(resultId: string): LightsAnswer | null {
  return current()[resultId] ?? null;
}

/** Liga ou desliga uma luz da verificação. Marcar qualquer luz desfaz o "nenhuma acesa". */
export function toggleLight(resultId: string, light: DashboardLight, now: number): void {
  const prev = current()[resultId]?.lights ?? [];
  const lights = prev.includes(light) ? prev.filter((l) => l !== light) : [...prev, light];
  // Desmarcar a última luz volta a "não respondido": a pessoa não disse que nenhuma está acesa.
  if (lights.length === 0) {
    clearLights(resultId);
    return;
  }
  save({
    ...current(),
    [resultId]: { lights: DASHBOARD_LIGHTS.filter((l) => lights.includes(l)), at: now },
  });
}

export function markNoLights(resultId: string, now: number): void {
  save({ ...current(), [resultId]: { lights: [], at: now } });
}

/** Volta a "não respondido" (para corrigir uma resposta). */
export function clearLights(resultId: string): void {
  const { [resultId]: _removed, ...rest } = current();
  save(rest);
}

/** Luzes marcadas, das vermelhas para as amarelas. */
export function sortBySeriousness(lights: readonly DashboardLight[]): DashboardLight[] {
  return [...lights].sort((a, b) => Number(SERIOUS_LIGHTS.has(b)) - Number(SERIOUS_LIGHTS.has(a)));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useLights(resultId: string): LightsAnswer | null {
  const answers = useSyncExternalStore(subscribe, current, current);
  return answers[resultId] ?? null;
}
