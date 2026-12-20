import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { AppState } from 'react-native';

import { nowMs } from '@/design-system/format';
import { stopTrip } from '@/trip/tripRecorder';

import {
  createObdService,
  DEFAULT_DEMO_SCENARIO,
  isDemoAllowed,
  listDemoScenarios,
} from './createObdService';
import type { ObdService, ObdViewState } from './ObdService';

import { feedRecording, stopRecording } from './liveRecording';
import { recordLiveSnapshot, resetSensorLog } from './sensorLog';

interface ObdContextValue {
  service: ObdService;
  demo: {
    scenarioId: string;
    setScenario: (id: string) => void;
    scenarios: { id: string; label: string }[];
  } | null;
}

const ObdContext = createContext<ObdContextValue | null>(null);

/**
 * Fornece o serviço OBD às telas. A escolha da implementação fica em `createObdService`.
 * `isDev` e `service` existem para testes; no app vêm de `__DEV__` e da fábrica.
 */
export function ObdProvider({
  children,
  service: injected,
  isDev = __DEV__,
}: {
  children: ReactNode;
  service?: ObdService;
  isDev?: boolean;
}) {
  const [scenarioId, setScenarioId] = useState(DEFAULT_DEMO_SCENARIO);
  const service = useMemo(
    () => injected ?? createObdService({ isDev }, scenarioId),
    [injected, isDev, scenarioId],
  );
  useEffect(() => () => service.dispose(), [service]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      stopTrip();
      service.cancel();
      service.stopLive();
      service.disconnect();
    });
    return () => subscription.remove();
  }, [service]);
  // Registro das leituras ao vivo da sessão (tela de detalhe do sensor). Começa do zero a
  // cada serviço novo e a cada nova conexão; nada sai do celular.
  useEffect(() => {
    resetSensorLog();
    let wasReady = service.getState().connection.step === 'READY';
    const record = () => {
      const { live, connection } = service.getState();
      const ready = connection.step === 'READY';
      if (ready && !wasReady) resetSensorLog();
      // Gravação de sessão: a conexão caiu, guarda o que já foi gravado.
      if (!ready && wasReady) stopRecording('DISCONNECTED', nowMs());
      wasReady = ready;
      if ((live.status === 'RUNNING' || live.status === 'PAUSED_MOVING') && live.snapshot) {
        recordLiveSnapshot(live.snapshot);
        feedRecording(live.snapshot);
      }
    };
    record();
    const unsubscribe = service.subscribe(record);
    return () => {
      unsubscribe();
      stopRecording('DISCONNECTED', nowMs());
    };
  }, [service]);
  const setScenario = useCallback((id: string) => setScenarioId(id), []);
  const demoAllowed = isDemoAllowed({ isDev });
  const scenarios = useMemo(() => listDemoScenarios({ isDev }), [isDev]);
  const value = useMemo<ObdContextValue>(
    () => ({ service, demo: demoAllowed ? { scenarioId, setScenario, scenarios } : null }),
    [service, demoAllowed, scenarioId, setScenario, scenarios],
  );
  return <ObdContext.Provider value={value}>{children}</ObdContext.Provider>;
}

function useObdContext(): ObdContextValue {
  const ctx = useContext(ObdContext);
  if (!ctx) throw new Error('useObd precisa estar dentro de <ObdProvider>');
  return ctx;
}

export function useObd(): { state: ObdViewState; service: ObdService } {
  const { service } = useObdContext();
  const state = useSyncExternalStore(service.subscribe, service.getState, service.getState);
  return { state, service };
}

/** Controle dos cenários de demonstração; `null` quando a demonstração não é permitida. */
export function useDemoScenario(): ObdContextValue['demo'] {
  return useObdContext().demo;
}
