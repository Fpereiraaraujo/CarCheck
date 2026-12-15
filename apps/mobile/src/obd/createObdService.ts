import { DemoObdService } from './demo/DemoObdService';
import { findScenario } from './demo/scenarios';
import type { ObdService } from './ObdService';
import { UnavailableObdService } from './UnavailableObdService';

export interface ObdEnvironment {
  /** `__DEV__` do React Native: verdadeiro só em build de desenvolvimento. */
  isDev: boolean;
}

/**
 * Decisão D8 (até o M7): demonstração só em build de desenvolvimento. Esta é a única regra;
 * as rotas de cenários também são protegidas, mas a proteção não depende delas.
 */
export function isDemoAllowed(env: ObdEnvironment): boolean {
  return env.isDev;
}

/** Raiz de composição: o único lugar que escolhe a implementação do serviço. */
export function createObdService(env: ObdEnvironment, scenarioId: string): ObdService {
  if (isDemoAllowed(env)) return new DemoObdService(findScenario(scenarioId), { isDev: env.isDev });
  return new UnavailableObdService();
}
