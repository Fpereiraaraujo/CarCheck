import { ObdSession } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';

import { createBleManagerDriver } from './ble/bleManagerDriver';
import { BleTransport } from './ble/BleTransport';
import type { BleDriver } from './ble/types';
import type { ObdService } from './ObdService';
import { SessionObdService } from './SessionObdService';
import { systemClock } from './systemClock';
import { UnavailableObdService } from './UnavailableObdService';

export interface ObdEnvironment {
  /** `__DEV__` do React Native: verdadeiro só em build de desenvolvimento. */
  isDev: boolean;
}

export const DEFAULT_DEMO_SCENARIO = 'sem-falhas';
/** Em desenvolvimento, escolher este "cenário" usa o scanner Bluetooth de verdade. */
export const REAL_SCANNER_ID = 'scanner-real';

export interface ObdDependencies {
  /** Devolve null quando o módulo nativo de Bluetooth não existe (Jest, build antigo). */
  loadBleDriver: () => BleDriver | null;
}

const defaultDependencies: ObdDependencies = { loadBleDriver: createBleManagerDriver };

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
  if (isDemoAllowed(env) && scenarioId !== REAL_SCANNER_ID) {
    return createSimulatedObdService(env, scenarioId);
  }
  return createLiveObdService(deps);
}

/** Scanner real por Bluetooth (origem REAL). Sem módulo nativo, serviço indisponível. */
export function createLiveObdService(deps: ObdDependencies = defaultDependencies): ObdService {
  const driver = deps.loadBleDriver();
  if (!driver) return new UnavailableObdService();
  const transport = new BleTransport(driver, systemClock);
  return new SessionObdService(new ObdSession(transport, systemClock), 'LIVE', () =>
    transport.dispose(),
  );
}

/** Sessão real do núcleo sobre o ELM327 simulado. Recusa rodar fora do desenvolvimento. */
export function createSimulatedObdService(env: ObdEnvironment, scenarioId: string): ObdService {
  const sim = env.isDev ? loadSimulator() : null;
  if (!sim) throw new Error('O simulador só pode ser usado em build de desenvolvimento (D8).');
  const transport = new sim.MockTransport(sim.findScenario(scenarioId), systemClock);
  return new SessionObdService(new ObdSession(transport, systemClock), 'DEMO');
}

export function listDemoScenarios(env: ObdEnvironment): { id: string; label: string }[] {
  const sim = isDemoAllowed(env) ? loadSimulator() : null;
  if (!sim) return [];
  return [
    { id: REAL_SCANNER_ID, label: copy.devScenarios.realScanner },
    ...sim.SCENARIOS.map((s) => ({ id: s.id, label: s.label })),
  ];
}
