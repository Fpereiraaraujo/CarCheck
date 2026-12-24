import type { DataOrigin, LiveRequest, Reading } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { withUnit } from '@/design-system/format';
import type { AlertRules } from '@/obd/alertRules';
import { LIVE_UNITS } from '@/obd/sensorLog';

import type { AlertSettings } from '../settings';
import type { Observation } from '../types';

const a = copy.alerts;

/** Referência genérica aprovada pelo Fernando em 19/12 (card), só com leituras seguidas. */
export const COOLANT_CRITICAL_C = 112;
export const TEMP_HYSTERESIS_C = 3;
export const FUEL_VERY_LOW = 5;
export const FUEL_EARLY = 20;
export const FUEL_HYSTERESIS = 3;
/** Com o motor funcionando, abaixo disto um sistema de 12 V provavelmente não está carregando. */
export const CHARGING_LOW_V = 12.8;
export const CHARGING_HYSTERESIS_V = 0.2;
/** Acima disto, com o motor funcionando, há carga em excesso (referência genérica, 12 V). */
export const OVERCHARGE_V = 15.5;
/** Leitura acima disto é de sistema de 24 V ou defeito de leitura: não julga. */
export const OVERCHARGE_MAX_V = 20;
export const ENGINE_RUNNING_RPM = 500;

/** Quanto cada nível precisa se manter antes de virar alerta (leituras do Ao vivo). */
export const NEED = {
  fuel: { samples: 3, ms: 5_000 },
  temperatureCritical: { samples: 3, ms: 20_000 },
  temperatureUser: { samples: 3, ms: 10_000 },
  charging: { samples: 5, ms: 30_000 },
  sensor: { samples: 3, ms: 5_000 },
} as const;

export interface LiveRuleContext {
  carId: string;
  origin: DataOrigin;
  at: number;
  readings: Partial<Record<LiveRequest, Reading<number>>>;
  settings: AlertSettings;
  userRules: AlertRules;
  /** Nível atual do episódio (para a histerese). */
  levelOf: (key: string) => number;
  /** Leitura feita parada na verificação: vale sem esperar várias amostras. */
  confirmed?: boolean;
}

const ok = (r: Reading<number> | undefined): number | null => (r?.status === 'OK' ? r.value : null);

/**
 * Nível com histerese: subir é imediato; descer exige passar a fronteira com folga, para uma
 * oscilação perto do limite não abrir e fechar o alerta sem parar.
 * `bounds[i]` = fronteira do nível i+1; `below` = o nível sobe quando o valor fica abaixo.
 */
export function levelWithHysteresis(
  value: number,
  bounds: readonly (number | null)[],
  prev: number,
  hysteresis: number,
  below: boolean,
): number {
  const beyond = (v: number, b: number) => (below ? v < b : v > b);
  let raw = 0;
  bounds.forEach((b, i) => {
    if (b !== null && beyond(value, b)) raw = Math.max(raw, i + 1);
  });
  if (raw >= prev) return raw;
  // Descendo: fica no nível anterior até sair da fronteira dele com folga.
  let level = prev;
  while (level > raw) {
    const b = bounds[level - 1];
    if (b === null || b === undefined) {
      level--;
      continue;
    }
    const cleared = below ? value >= b + hysteresis : value <= b - hysteresis;
    if (!cleared) break;
    level--;
  }
  return Math.max(level, raw);
}

export function fuelObservation(ctx: LiveRuleContext): Observation | null {
  if (!ctx.settings.fuel) return null;
  const key = `fuel.low:${ctx.carId}:tank`;
  const reading = ctx.readings.FUEL_LEVEL;
  if (!reading) return null;
  const base = {
    key,
    ruleId: 'fuel.low' as const,
    category: 'fuel' as const,
    carId: ctx.carId,
    origin: ctx.origin,
    at: ctx.at,
  };
  const v = ok(reading);
  if (v === null) return { ...base, level: null };
  const bounds = [
    ctx.settings.fuelEarly ? FUEL_EARLY : null,
    ctx.settings.fuelThreshold,
    FUEL_VERY_LOW,
  ];
  const level = levelWithHysteresis(v, bounds, ctx.levelOf(key), FUEL_HYSTERESIS, true);
  const text = withUnit(v, 'percent');
  const variant = level === 3 ? a.fuel.veryLow : level === 2 ? a.fuel.low : a.fuel.early;
  return {
    ...base,
    level,
    need: ctx.confirmed ? { samples: 1, ms: 0 } : NEED.fuel,
    ...(level > 0
      ? {
          present: {
            title: variant.title,
            body: variant.body(text),
            severity: level === 1 ? ('info' as const) : ('warning' as const),
            source: 'ecu' as const,
            sensor: 'FUEL_LEVEL',
            value: v,
            unit: 'percent' as const,
            note: a.fuel.note,
            route: '/sensor/FUEL_LEVEL',
          },
        }
      : {}),
  };
}

export function temperatureObservation(ctx: LiveRuleContext): Observation | null {
  if (!ctx.settings.temperature || ctx.confirmed) return null;
  const key = `temperature.high:${ctx.carId}:coolant`;
  const reading = ctx.readings.COOLANT_TEMP;
  if (!reading) return null;
  const base = {
    key,
    ruleId: 'temperature.high' as const,
    category: 'temperature' as const,
    carId: ctx.carId,
    origin: ctx.origin,
    at: ctx.at,
  };
  const v = ok(reading);
  if (v === null) return { ...base, level: null };
  const user = ctx.settings.sensorLimits ? (ctx.userRules.COOLANT_TEMP?.above ?? null) : null;
  const bounds = [user !== null && user < COOLANT_CRITICAL_C ? user : null, COOLANT_CRITICAL_C];
  const level = levelWithHysteresis(v, bounds, ctx.levelOf(key), TEMP_HYSTERESIS_C, false);
  const text = withUnit(v, 'celsius');
  return {
    ...base,
    level,
    need: level === 2 ? NEED.temperatureCritical : NEED.temperatureUser,
    ...(level > 0
      ? {
          present:
            level === 2
              ? {
                  title: a.temperature.critical.title,
                  body: a.temperature.critical.body(text),
                  severity: 'critical' as const,
                  source: 'ecu' as const,
                  sensor: 'COOLANT_TEMP',
                  value: v,
                  unit: 'celsius' as const,
                  note: a.temperature.note,
                  route: '/sensor/COOLANT_TEMP',
                }
              : {
                  title: a.temperature.user.title,
                  body: a.temperature.user.body(text, withUnit(user ?? 0, 'celsius')),
                  severity: 'warning' as const,
                  source: 'ecu' as const,
                  sensor: 'COOLANT_TEMP',
                  value: v,
                  unit: 'celsius' as const,
                  note: a.sensor.note,
                  route: '/sensor/COOLANT_TEMP',
                },
        }
      : {}),
  };
}

export function chargingObservation(ctx: LiveRuleContext): Observation | null {
  if (!ctx.settings.electrical || ctx.confirmed) return null;
  const key = `electrical.charging:${ctx.carId}:ecu`;
  const volts = ok(ctx.readings.CONTROL_MODULE_VOLTAGE);
  const rpmReading = ctx.readings.ENGINE_RPM;
  const rpm = ok(rpmReading);
  // Sem tensão ou com o motor parado não dá para julgar a carga: não muda nada.
  if (!ctx.readings.CONTROL_MODULE_VOLTAGE) return null;
  const base = {
    key,
    ruleId: 'electrical.charging' as const,
    category: 'electrical' as const,
    carId: ctx.carId,
    origin: ctx.origin,
    at: ctx.at,
  };
  if (volts === null || rpm === null || rpm < ENGINE_RUNNING_RPM) return { ...base, level: null };
  const level = levelWithHysteresis(
    volts,
    [CHARGING_LOW_V],
    ctx.levelOf(key),
    CHARGING_HYSTERESIS_V,
    true,
  );
  return {
    ...base,
    level,
    need: NEED.charging,
    ...(level > 0
      ? {
          present: {
            title: a.electrical.charging.title,
            body: a.electrical.charging.body(withUnit(volts, 'volt')),
            severity: 'warning' as const,
            source: 'ecu' as const,
            sensor: 'CONTROL_MODULE_VOLTAGE',
            value: volts,
            unit: 'volt' as const,
            note: a.electrical.note,
            route: '/bateria',
          },
        }
      : {}),
  };
}

/** Carga em excesso: mesma leitura da carga baixa, com o motor funcionando. */
export function overchargeObservation(ctx: LiveRuleContext): Observation | null {
  if (!ctx.settings.electrical || ctx.confirmed || !ctx.readings.CONTROL_MODULE_VOLTAGE)
    return null;
  const key = `electrical.charging:${ctx.carId}:over`;
  const volts = ok(ctx.readings.CONTROL_MODULE_VOLTAGE);
  const rpm = ok(ctx.readings.ENGINE_RPM);
  const base = {
    key,
    ruleId: 'electrical.charging' as const,
    category: 'electrical' as const,
    carId: ctx.carId,
    origin: ctx.origin,
    at: ctx.at,
  };
  if (volts === null || volts > OVERCHARGE_MAX_V || rpm === null || rpm < ENGINE_RUNNING_RPM)
    return { ...base, level: null };
  const level = levelWithHysteresis(
    volts,
    [OVERCHARGE_V],
    ctx.levelOf(key),
    CHARGING_HYSTERESIS_V,
    false,
  );
  return {
    ...base,
    level,
    need: NEED.charging,
    ...(level > 0
      ? {
          present: {
            title: a.electrical.overcharge.title,
            body: a.electrical.overcharge.body(withUnit(volts, 'volt')),
            severity: 'warning' as const,
            source: 'ecu' as const,
            sensor: 'CONTROL_MODULE_VOLTAGE',
            value: volts,
            unit: 'volt' as const,
            note: a.electrical.overcharge.note,
            route: '/bateria',
          },
        }
      : {}),
  };
}

/** Limites que o usuário escolheu por sensor (exceto temperatura, tratada acima). */
export function sensorLimitObservations(ctx: LiveRuleContext): Observation[] {
  if (!ctx.settings.sensorLimits || ctx.confirmed) return [];
  const out: Observation[] = [];
  for (const [sensor, rule] of Object.entries(ctx.userRules) as [
    LiveRequest,
    AlertRules[LiveRequest],
  ][]) {
    if (!rule || sensor === 'COOLANT_TEMP') continue;
    const reading = ctx.readings[sensor];
    if (!reading) continue;
    const key = `sensor.limit:${ctx.carId}:${sensor}`;
    const base = {
      key,
      ruleId: 'sensor.limit' as const,
      category: 'sensor' as const,
      carId: ctx.carId,
      origin: ctx.origin,
      at: ctx.at,
    };
    const v = ok(reading);
    if (v === null) {
      out.push({ ...base, level: null });
      continue;
    }
    const unit = LIVE_UNITS[sensor];
    const prev = ctx.levelOf(key);
    const hyst = (limit: number) => Math.max(Math.abs(limit) * 0.02, unit === 'volt' ? 0.1 : 1);
    let level = 0;
    let limit = 0;
    let above = true;
    if (rule.above !== undefined) {
      level = levelWithHysteresis(v, [rule.above], prev, hyst(rule.above), false);
      limit = rule.above;
    }
    if (level === 0 && rule.below !== undefined) {
      level = levelWithHysteresis(v, [rule.below], prev, hyst(rule.below), true);
      limit = rule.below;
      above = false;
    }
    const name = copy.live.tiles[sensor];
    out.push({
      ...base,
      level,
      need: NEED.sensor,
      ...(level > 0
        ? {
            present: {
              title: above ? a.sensor.above(name) : a.sensor.below(name),
              body: a.sensor.body(withUnit(v, unit), withUnit(limit, unit)),
              severity: 'warning' as const,
              source: 'ecu' as const,
              sensor,
              value: v,
              unit,
              note: a.sensor.note,
              route: `/sensor/${sensor}`,
            },
          }
        : {}),
    });
  }
  return out;
}

export function liveObservations(ctx: LiveRuleContext): Observation[] {
  return [
    fuelObservation(ctx),
    temperatureObservation(ctx),
    chargingObservation(ctx),
    overchargeObservation(ctx),
    ...sensorLimitObservations(ctx),
  ].filter((o): o is Observation => o !== null);
}
