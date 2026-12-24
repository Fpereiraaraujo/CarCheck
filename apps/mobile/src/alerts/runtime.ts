import type { DataOrigin, DiagnosticResult, LiveSnapshot, MilStatus } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { getAlertRules } from '@/obd/alertRules';
import type { ObdViewState } from '@/obd/ObdService';
import type { DocumentsData } from '@/documents/documents';
import type { MaintenanceData } from '@/maintenance/maintenance';
import { vehicleName, type Garage } from '@/vehicle/vehicle';

import { applyObservations, forgetCar, markProcessed, type EngineResult } from './engine';
import { diagnosticObservations } from './rules/diagnostic';
import { documentObservations } from './rules/documents';
import { liveObservations } from './rules/live';
import { maintenanceObservations, serviceObservations } from './rules/maintenance';
import { milObservations } from './rules/mil';
import type { AlertSettings } from './settings';
import type { AlertsState, Observation } from './types';

/**
 * Liga as fontes do app (leituras, verificações, garagem, manutenção) ao motor. Funções puras
 * por evento, para testar sem React; o `AlertsProvider` só chama na hora certa.
 */
export const DEMO_CAR = 'demo';
export const NO_CAR = 'default';

/** Dado simulado nunca vai para um carro real (ADR 0005). */
export function alertCarId(origin: DataOrigin, garage: Garage): string {
  if (origin !== 'REAL') return DEMO_CAR;
  return garage.activeId ?? NO_CAR;
}

export function carNames(garage: Garage): Record<string, string> {
  return Object.fromEntries(garage.cars.map((c) => [c.id, vehicleName(c)]));
}

const levelOf = (state: AlertsState) => (key: string) => state.episodes[key]?.level ?? 0;

export function onLiveSnapshot(
  state: AlertsState,
  snapshot: LiveSnapshot,
  origin: DataOrigin,
  garage: Garage,
  settings: AlertSettings,
  now: number,
): EngineResult {
  const carId = alertCarId(origin, garage);
  const obs = liveObservations({
    carId,
    origin,
    at: snapshot.at,
    readings: snapshot.readings,
    settings,
    userRules: getAlertRules(carId === DEMO_CAR || carId === NO_CAR ? 'default' : carId),
    levelOf: levelOf(state),
  });
  return applyObservations(state, obs, now);
}

/** Luz de injeção lida pelo monitoramento em segundo plano (ADR 0019). */
export function onMilStatus(
  state: AlertsState,
  mil: MilStatus,
  garage: Garage,
  settings: AlertSettings,
  now: number,
): EngineResult {
  return applyObservations(
    state,
    milObservations(mil, alertCarId(mil.origin, garage), settings),
    now,
  );
}

export function onDiagnosticResult(
  state: AlertsState,
  result: DiagnosticResult,
  garage: Garage,
  settings: AlertSettings,
  now: number,
): EngineResult {
  if (state.processed.includes(`dx:${result.id}`)) return { state, fresh: [] };
  if (result.context?.purchaseRequestAt != null) return { state, fresh: [] };
  const carId =
    result.origin === 'REAL' && result.context
      ? (result.context.vehicleId ?? NO_CAR)
      : alertCarId(result.origin, garage);
  if (carId !== DEMO_CAR && carId !== NO_CAR && !garage.cars.some((car) => car.id === carId))
    return { state, fresh: [] };
  const obs: Observation[] = diagnosticObservations(result, carId, state, settings);
  const fuel = liveObservations({
    carId,
    origin: result.origin,
    at: result.finishedAt,
    readings: { FUEL_LEVEL: result.readings.FUEL_LEVEL } as LiveSnapshot['readings'],
    settings,
    userRules: {},
    levelOf: levelOf(state),
    confirmed: true,
  });
  const out = applyObservations(state, [...obs, ...fuel], now);
  return { ...out, state: markProcessed(out.state, [`dx:${result.id}`]) };
}

/** Conexão caiu no meio (erro) = episódio aberto; voltou a ficar pronta = fecha. */
export function onConnectionChange(
  state: AlertsState,
  prev: ObdViewState['connection']['step'],
  next: ObdViewState,
  garage: Garage,
  settings: AlertSettings,
  now: number,
): EngineResult {
  if (!settings.connection || next.mode === 'UNAVAILABLE') return { state, fresh: [] };
  const step = next.connection.step;
  const carId = alertCarId(next.origin, garage);
  const key = `connection.lost:${carId}:scanner`;
  const base = {
    key,
    ruleId: 'connection.lost' as const,
    category: 'connection' as const,
    carId,
    origin: next.origin,
    at: now,
  };
  // Carro desligado é o fim normal do uso, não uma queda: sem alerta.
  if (next.connection.step === 'ERROR' && next.connection.code === 'VEHICLE_OFF')
    return { state, fresh: [] };
  if (prev === 'READY' && step === 'ERROR') {
    return applyObservations(
      state,
      [
        {
          ...base,
          level: 1,
          notify: false,
          present: {
            title: copyConnection.title,
            body: copyConnection.body,
            severity: 'info',
            source: 'scanner',
            route: '/conexao',
          },
        },
      ],
      now,
    );
  }
  if (step === 'READY' && prev !== 'READY')
    return applyObservations(state, [{ ...base, level: 0 }], now);
  return { state, fresh: [] };
}

const copyConnection = copy.alerts.connection.lost;

export function onMaintenance(
  state: AlertsState,
  garage: Garage,
  data: MaintenanceData,
  settings: AlertSettings,
  now: number,
  documents: DocumentsData = {},
): EngineResult {
  // Carros removidos da garagem: somem os alertas deles (exceto demonstração e "sem carro").
  let s = state;
  const ids = new Set(garage.cars.map((c) => c.id));
  for (const carId of new Set(s.alerts.map((a) => a.carId)))
    if (carId !== DEMO_CAR && carId !== NO_CAR && !ids.has(carId)) s = forgetCar(s, carId);
  const services = serviceObservations(s, data, carNames(garage));
  const obs = [
    ...maintenanceObservations(garage, data, now, settings),
    ...documentObservations(garage, documents, now, settings),
    ...services.observations,
  ];
  const out = applyObservations(s, obs, now);
  return { ...out, state: markProcessed(out.state, services.processed) };
}
