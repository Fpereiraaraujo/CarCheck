import type { DiagnosticResult } from '@carcheck/obd-core';

import type { Alert } from '@/alerts/types';
import type { BatteryRecord } from '@/battery/batteryTest';
import { copy } from '@/copy/pt-BR';
import type { LightsAnswer } from '@/dashboard/dashboardLights';
import { averageConsumption, type Expense } from '@/expenses/expenses';
import type { ItemStatus } from '@/maintenance/maintenance';
import type { SensorLog } from '@/obd/sensorLog';
import type { TripRecord } from '@/trip/tripRecorder';
import type { Car } from '@/vehicle/vehicle';

import {
  buildVehicleContext,
  enrichContext,
  focusedPart,
  withLiveReadings,
  type Evidence,
  type Intent,
  type VehicleContext,
} from './context';

/** O servidor recusa contexto + pergunta acima de 12.000 bytes; a pergunta fica com a folga. */
export const MAX_CONTEXT_BYTES = 10_000;
const MAX_EVIDENCE = 60;

export function utf8Bytes(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export interface ChatSources {
  car: Car;
  result: DiagnosticResult | null;
  connected: boolean;
  focus: string | undefined;
  alerts: readonly Alert[];
  maintenance: readonly ItemStatus[];
  trips: readonly TripRecord[];
  expenses: readonly Expense[];
  /** Testes de bateria, do mais novo para o mais antigo. */
  tests?: readonly BatteryRecord[];
  /** Luzes do painel que a pessoa marcou na última verificação. */
  lights?: LightsAnswer | null;
  log: SensorLog;
  origin: DiagnosticResult['origin'];
  now: number;
}

/** O que a pessoa registrou do carro: quilometragem, serviços em dia e consumo pelos tanques. */
function ownerEvidence({ car, maintenance, expenses }: ChatSources): Evidence[] {
  const a = copy.ai.intelligence;
  const evidence: Evidence[] = [];
  const base = { status: 'OK', source: 'USER' } as const;
  if (car.odometerKm !== null)
    evidence.push({
      ...base,
      id: 'user:odometer',
      label: a.odometer,
      at: car.odometerAt,
      value: car.odometerKm,
      unit: 'km',
      kind: null,
    });
  const kmPerL = averageConsumption(expenses.filter((e) => e.carId === car.id));
  if (kmPerL !== null)
    evidence.push({
      ...base,
      id: 'user:consumption',
      label: a.tankConsumption,
      at: null,
      value: Math.round(kmPerL * 10) / 10,
      unit: 'km/l',
      kind: 'CALCULATED',
    });
  for (const item of maintenance.filter((s) => s.last && s.status === 'OK').slice(0, 8))
    evidence.push({
      ...base,
      // Id próprio: em dia não é achado, então não entra no resumo local.
      id: `service:${item.item}`,
      label: copy.maintenance.items[item.item].name,
      at: item.last?.at ?? null,
      value: `${a.maintenanceOk}${item.custom ? '' : ` · ${a.genericInterval}`}`,
      unit: null,
      kind: 'CALCULATED',
    });
  return evidence;
}

const BATTERY_ROWS = ['resting', 'crank', 'charging'] as const;

/** Último teste de bateria real deste carro. Medida reprovada vai como regra: é um achado. */
function batteryEvidence({ car, tests = [] }: ChatSources): Evidence[] {
  const last = tests.find((t) => t.carId === car.id && t.origin === 'REAL');
  if (!last) return [];
  return BATTERY_ROWS.flatMap((key) => {
    const { volts, verdict, tone } = last[key];
    if (volts === null) return [];
    const bad = tone === 'attention' || tone === 'serious';
    return [
      {
        id: `battery:${key}`,
        label: `${copy.battery.title}: ${copy.battery.rows[key]}`,
        status: 'OK',
        at: last.at,
        source: bad ? ('RULE' as const) : ('SCANNER' as const),
        value: `${copy.battery.volts(volts)}. ${copy.battery.verdicts[verdict]}`,
        unit: null,
        kind: 'MEASURED',
      },
    ];
  });
}

/** Luz que a pessoa disse ver acesa: informada por ela, nunca lida do carro. */
function lightEvidence({ result, lights }: ChatSources): Evidence[] {
  if (!lights || result?.origin !== 'REAL') return [];
  return lights.lights.map((light) => ({
    id: `light:${light}`,
    label: copy.dashboard.alerts[light].title,
    status: 'OK',
    at: lights.at,
    source: 'USER' as const,
    value: copy.dashboard.informedByYou,
    unit: null,
    kind: null,
  }));
}

/** Peças que o teste de bateria mede. */
const BATTERY_FOCUS: ReadonlySet<string> = new Set(['battery', 'starter', 'alternator', 'belt']);

/** Do que mais importa para o que menos importa, para o corte por tamanho tirar do fim. */
function rank(e: Evidence, focused: ReadonlySet<string>): number {
  if (focused.has(e.id)) return 0;
  if (e.id === 'mil' || e.id.startsWith('dtc:') || e.id.startsWith('light:') || e.source === 'RULE') return 1; // prettier-ignore
  if (e.status === 'OK') return 2;
  return e.status === 'REFERENCE' ? 3 : 4;
}

export function fitContext(
  context: VehicleContext,
  focused: ReadonlySet<string> = new Set(),
): VehicleContext {
  const ordered = context.evidence
    .map((e, i) => ({ e, i, r: rank(e, focused) }))
    .sort((x, y) => x.r - y.r || x.i - y.i)
    .map(({ e }) => e);
  const limitations = [...context.limitations, copy.ai.intelligence.trimmed];
  let size = utf8Bytes(JSON.stringify({ ...context, evidence: [], limitations }));
  const evidence: Evidence[] = [];
  for (const e of ordered) {
    size += utf8Bytes(JSON.stringify(e)) + 1;
    if (size > MAX_CONTEXT_BYTES || evidence.length === MAX_EVIDENCE) break;
    evidence.push(e);
  }
  const trimmed = evidence.length < ordered.length;
  return { ...context, evidence, limitations: trimmed ? limitations : context.limitations };
}

/**
 * Contexto da conversa: o carro inteiro, para a IA poder mudar de assunto junto com a pessoa, com o
 * que ela tocou (código, peça, sensor, alerta) na frente. Só leituras reais deste carro entram.
 */
export function buildChatContext(sources: ChatSources): VehicleContext {
  const { car, result, connected, focus, alerts, maintenance, trips, log, origin, now } = sources;
  const build = (on: string | undefined) =>
    enrichContext(
      withLiveReadings(buildVehicleContext(car, result, connected, on), car.id, log, origin, now),
      car.id,
      alerts,
      maintenance,
      trips,
      on,
    );
  const whole = build(undefined);
  const focused = focus ? [...build(focus).evidence] : [];
  const battery = batteryEvidence(sources);
  const part = focusedPart(focus);
  if (part && BATTERY_FOCUS.has(part)) focused.push(...battery);
  const ids = new Set(focused.map((e) => e.id));
  const owner = [...battery, ...lightEvidence(sources), ...ownerEvidence(sources)];
  return fitContext(
    {
      ...whole,
      evidence: [...focused, ...[...whole.evidence, ...owner].filter((e) => !ids.has(e.id))],
    },
    ids,
  );
}

/** Peça e compra têm instruções próprias no servidor; o resto é conversa. */
export function chatIntent(focus: string | undefined): Intent {
  if (focus === 'purchase') return 'purchase';
  return focus?.startsWith('part:') ? 'component' : 'question';
}
