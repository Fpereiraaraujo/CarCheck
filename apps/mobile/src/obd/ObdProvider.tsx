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

import { createObdService, isDemoAllowed } from './createObdService';
import { DEFAULT_SCENARIO_ID } from './demo/scenarios';
import type { ObdService, ObdViewState } from './ObdService';

interface ObdContextValue {
  service: ObdService;
  demo: { scenarioId: string; setScenario: (id: string) => void } | null;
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
  const [scenarioId, setScenarioId] = useState(DEFAULT_SCENARIO_ID);
  const service = useMemo(
    () => injected ?? createObdService({ isDev }, scenarioId),
    [injected, isDev, scenarioId],
  );
  useEffect(() => () => service.dispose(), [service]);
  const setScenario = useCallback((id: string) => setScenarioId(id), []);
  const demoAllowed = isDemoAllowed({ isDev });
  const value = useMemo<ObdContextValue>(
    () => ({ service, demo: demoAllowed ? { scenarioId, setScenario } : null }),
    [service, demoAllowed, scenarioId, setScenario],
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
