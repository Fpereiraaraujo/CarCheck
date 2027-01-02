import { ConversationRecorder, ObdSession } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { bySystem, isIphone } from '@/native/platform';

import { activeCarAllowsExpanded } from '@/vehicle/expandedCar';

import { createBleManagerDriver } from './ble/bleManagerDriver';
import { BleTransport } from './ble/BleTransport';
import { createIosBleDriver } from './ble/iosBleDriver';
import type { BleDriver } from './ble/types';
import { createClassicSerialDriver } from './classic/classicSerialDriver';
import { ClassicTransport } from './classic/ClassicTransport';
import type { ClassicDriver } from './classic/types';
import { preferencesConversationStore } from './conversationStore';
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
/** Em desenvolvimento, escolher este "cenário" usa o scanner Bluetooth de verdade. */
export const REAL_SCANNER_ID = 'scanner-real';

export interface ObdDependencies {
  /** Devolve null quando o módulo nativo de Bluetooth não existe (Jest, build antigo). */
  loadBleDriver: () => BleDriver | null;
  /** Devolve null sem o módulo nativo local de Bluetooth clássico (Jest, iOS, build antigo). */
  loadClassicDriver?: () => ClassicDriver | null;
}

const defaultDependencies: ObdDependencies = {
  loadBleDriver: bySystem({ android: createBleManagerDriver, iphone: createIosBleDriver }),
  loadClassicDriver: createClassicSerialDriver,
};

type RealTransport = (BleTransport | ClassicTransport | DualTransport) & { dispose(): void };

/** Transporte real: BLE, clássico ou os dois juntos, conforme os módulos nativos presentes. */
export function createRealTransport(deps: ObdDependencies): RealTransport | null {
  const bleDriver = deps.loadBleDriver();
  const classicDriver = deps.loadClassicDriver?.() ?? null;
  const ble = bleDriver ? new BleTransport(bleDriver, systemClock) : null;
  const classic = classicDriver ? new ClassicTransport(classicDriver) : null;
  if (ble && classic) return new DualTransport(ble, classic);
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
  if (scenarioId === REAL_SCANNER_ID) return createRecordedLiveObdService(env, deps);
  return createSimulatedObdService(env, scenarioId);
}

/**
 * Só em desenvolvimento: scanner real com gravação da conversa (trace). Ao fim de cada
 * verificação o trace sai no log do Metro com o prefixo [carcheck-trace], para virar
 * teste de replay. Contém só comandos da allowlist e respostas; sem VIN, placa ou local,
 * e o endereço Bluetooth do aparelho é trocado por "scanner".
 */
function createRecordedLiveObdService(env: ObdEnvironment, deps: ObdDependencies): ObdService {
  const sim = env.isDev ? loadSimulator() : null;
  const transport = createRealTransport(deps);
  if (!sim || !transport) return new UnavailableObdService();
  const recorder = new ConversationRecorder(transport, systemClock);
  return new SessionObdService(new ObdSession(recorder, systemClock), 'LIVE', {
    recorder,
    store: preferencesConversationStore,
    onDispose: () => transport.dispose(),
    onFinished: (state) => {
      const name =
        state.connection.step === 'READY' ? state.connection.device.name : 'desconhecido';
      const trace = recorder.toTrace(
        { id: 'scanner', name },
        `Leitura real ${new Date(systemClock.now()).toISOString().slice(0, 10)}`,
      );
      console.log(`[carcheck-trace] ${JSON.stringify(trace)}`);
    },
  });
}

/** Scanner real por Bluetooth (origem REAL). Sem módulo nativo, serviço indisponível. */
export function createLiveObdService(deps: ObdDependencies = defaultDependencies): ObdService {
  const transport = createRealTransport(deps);
  if (!transport) return new UnavailableObdService();
  // Grava a conversa (só memória, até a próxima conexão) para a tela "Testar o scanner".
  const recorder = new ConversationRecorder(transport, systemClock);
  const session = new ObdSession(recorder, systemClock);
  // Versão da loja: airbag, ABS e câmbio fechados no núcleo, não só escondidos na tela (ADR 0026).
  if (process.env.EXPO_PUBLIC_CARCHECK_STORE === '1') session.blockModules();
  // Leitura expandida: só no Android, fora da loja e no carro de teste (ADR 0104 e 0027).
  else if (!isIphone) session.allowExpandedReal();
  return new SessionObdService(session, 'LIVE', {
    recorder,
    expandedReal: activeCarAllowsExpanded,
    store: preferencesConversationStore,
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
