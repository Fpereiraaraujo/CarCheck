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

import { DemoObdService } from './demo/DemoObdService';
import { DEFAULT_SCENARIO_ID, findScenario } from './demo/scenarios';
import type { ObdService, ObdViewState } from './ObdService';

interface ObdContextValue {
  service: ObdService;
  scenarioId: string;
  setScenario: (id: string) => void;
}

const ObdContext = createContext<ObdContextValue | null>(null);

/**
 * Raiz de composição: o único lugar que escolhe a implementação do serviço.
 * No M1 é sempre a demonstração.
 */
export function ObdProvider({
  children,
  service: injected,
}: {
  children: ReactNode;
  service?: ObdService;
}) {
  const [scenarioId, setScenarioId] = useState(DEFAULT_SCENARIO_ID);
  const service = useMemo(
    () => injected ?? new DemoObdService(findScenario(scenarioId)),
    [injected, scenarioId],
  );
  useEffect(() => () => service.dispose(), [service]);
  const setScenario = useCallback((id: string) => setScenarioId(id), []);
  const value = useMemo(
    () => ({ service, scenarioId, setScenario }),
    [service, scenarioId, setScenario],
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

export function useDemoScenario(): Pick<ObdContextValue, 'scenarioId' | 'setScenario'> {
  const { scenarioId, setScenario } = useObdContext();
  return { scenarioId, setScenario };
}
