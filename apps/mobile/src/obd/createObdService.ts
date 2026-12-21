import { ConversationRecorder, ExperimentalReadAccess, ObdSession } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { getGarage } from '@/vehicle/vehicle';

import { createBleManagerDriver } from './ble/bleManagerDriver';
import { BleTransport } from './ble/BleTransport';
import type { BleDriver } from './ble/types';
import { createClassicSerialDriver } from './classic/classicSerialDriver';
import { ClassicTransport } from './classic/ClassicTransport';
import type { ClassicDriver } from './classic/types';
import { DualTransport } from './DualTransport';
import type { ObdService } from './ObdService';
import { SessionObdService } from './SessionObdService';
import { systemClock } from './systemClock';
import { UnavailableObdService } from './UnavailableObdService';

export interface ObdEnvironment {
  /** `__DEV__` do React Native: verdadeiro só em build de desenvolvimento. */
  isDev: boolean;
}

export const DEFAULT_DEMO_SCENARIO = 'sem-falhas';
/** Identificador de scanner físico, bloqueado pelo Safety Engine. */
export const REAL_SCANNER_ID = 'scanner-real';

export interface ObdDependencies {
  /** Devolve null quando o módulo nativo de Bluetooth não existe (Jest, build antigo). */
  loadBleDriver: (access?: ExperimentalReadAccess) => BleDriver | null;
  /** Devolve null sem o módulo nativo local de Bluetooth clássico (Jest, iOS, build antigo). */
  loadClassicDriver?: (access?: ExperimentalReadAccess) => ClassicDriver | null;
}

const defaultDependencies: ObdDependencies = {
  loadBleDriver: createBleManagerDriver,
  loadClassicDriver: createClassicSerialDriver,
};

type RealTransport = (BleTransport | ClassicTransport | DualTransport) & { dispose(): void };

/** Transporte real: BLE, clássico ou os dois juntos, conforme os módulos nativos presentes. */
export function createRealTransport(
  deps: ObdDependencies,
  access?: ExperimentalReadAccess,
): RealTransport | null {
  const bleDriver = deps.loadBleDriver(access);
  const classicDriver = deps.loadClassicDriver?.(access) ?? null;
  const ble = bleDriver ? new BleTransport(bleDriver, systemClock, access) : null;
  const classic = classicDriver ? new ClassicTransport(classicDriver, access) : null;
  if (ble && classic) return new DualTransport(ble, classic, access);
  return ble ?? classic;
}

/**
 * Decisão D8 (até o M7): demonstração só em build de desenvolvimento. Esta é a única regra;
 * as rotas de cenários também são protegidas, mas a proteção não depende delas.
 */
export function isDemoAllowed(env: ObdEnvironment): boolean {
  return env.isDev;
}

type Simulator = typeof import('@carcheck/obd-sim');

/**
 * Carrega o simulador só em desenvolvimento. O `if (__DEV__)` literal faz o Metro remover
 * o simulador (e seus dados fictícios) do bundle de produção.
 */
function loadSimulator(): Simulator | null {
  if (__DEV__) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- carga condicional (ADR 0007)
    return require('@carcheck/obd-sim') as Simulator;
  }
  return null;
}

/** Raiz de composição: o único lugar que escolhe a implementação do serviço. */
export function createObdService(
  env: ObdEnvironment,
  scenarioId: string,
  deps: ObdDependencies = defaultDependencies,
): ObdService {
  if (!isDemoAllowed(env)) return createLiveObdService(deps);
  if (scenarioId === REAL_SCANNER_ID) return createLiveObdService(deps);
  return createSimulatedObdService(env, scenarioId);
}

/** Piloto pessoal Cerato, opt-in na compilação e limitado ao perfil cadastrado. */
export function createLiveObdService(deps: ObdDependencies = defaultDependencies): ObdService {
  if (process.env.EXPO_PUBLIC_CARCHECK_CERATO_EXPERIMENTAL !== '1')
    return new UnavailableObdService('ADAPTER_NOT_VALIDATED');
  const access = new ExperimentalReadAccess(() => {
    const garage = getGarage();
    const car = garage.cars.find((candidate) => candidate.id === garage.activeId);
    return (
      !!car &&
      car.make.trim().toLowerCase() === 'kia' &&
      car.model.trim().toLowerCase().includes('cerato') &&
      car.year === 2011
    );
  });
  const transport = createRealTransport(deps, access);
  if (!transport) return new UnavailableObdService();
  const recorder = new ConversationRecorder(transport, systemClock);
  return new SessionObdService(new ObdSession(recorder, systemClock), 'LIVE', {
    recorder,
    onDispose: () => transport.dispose(),
  });
}
/** Sessão real do núcleo sobre o ELM327 simulado. Recusa rodar fora do desenvolvimento. */
export function createSimulatedObdService(env: ObdEnvironment, scenarioId: string): ObdService {
  const sim = env.isDev ? loadSimulator() : null;
  if (!sim) throw new Error('O simulador só pode ser usado em build de desenvolvimento (D8).');
  const transport = new sim.MockTransport(sim.findScenario(scenarioId), systemClock);
  const recorder = new ConversationRecorder(transport, systemClock);
  return new SessionObdService(new ObdSession(recorder, systemClock), 'DEMO', { recorder });
}

export function listDemoScenarios(env: ObdEnvironment): { id: string; label: string }[] {
  const sim = isDemoAllowed(env) ? loadSimulator() : null;
  if (!sim) return [];
  return [
    { id: REAL_SCANNER_ID, label: copy.devScenarios.realScanner },
    ...sim.SCENARIOS.map((s) => ({ id: s.id, label: s.label })),
  ];
}
