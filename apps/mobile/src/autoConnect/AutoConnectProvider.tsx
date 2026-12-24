import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { useObd } from '@/obd/ObdProvider';

import { AutoConnectController, settleAutoSettings, type AutoStatus } from './autoConnect';

const AutoContext = createContext<AutoConnectController | null>(null);

/**
 * Liga o "conectar sozinho" ao ciclo do app: tenta ao abrir e sempre que o app volta para a
 * frente; para de tentar quando vai para o fundo. Não roda nada com o app fechado.
 */
export function AutoConnectProvider({ children }: { children: ReactNode }) {
  const { service } = useObd();
  const controller = useMemo(() => new AutoConnectController(service), [service]);
  useEffect(() => {
    settleAutoSettings();
    controller.wake();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') controller.wake();
      else if (s === 'background') controller.sleep();
    });
    return () => {
      sub.remove();
      controller.dispose();
    };
  }, [controller]);
  return <AutoContext.Provider value={controller}>{children}</AutoContext.Provider>;
}

const OFF: AutoStatus = { status: 'OFF' };
const noop = () => () => {};

/** Estado do conectar sozinho. Fora do provedor (testes de tela isolados), fica desligado. */
export function useAutoConnect(): { status: AutoStatus; retry: () => void } {
  const controller = useContext(AutoContext);
  const status = useSyncExternalStore(
    controller?.subscribe ?? noop,
    controller?.getStatus ?? (() => OFF),
    controller?.getStatus ?? (() => OFF),
  );
  return { status, retry: () => controller?.retry() };
}
