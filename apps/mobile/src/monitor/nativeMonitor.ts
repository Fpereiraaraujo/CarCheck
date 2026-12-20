import { requireOptionalNativeModule } from 'expo';

/**
 * Ponte do módulo local `carcheck-monitor` (serviço em primeiro plano connectedDevice,
 * ADR 0019). Build antigo, sem o módulo: tudo devolve "indisponível" e o monitoramento só roda
 * com o app na tela.
 */
export type NativeStopReason = 'notification' | 'task_removed' | 'start_failed';

interface MonitorNativeModule {
  start(title: string, text: string, stopLabel: string, channelName: string): Promise<boolean>;
  update(text: string): Promise<boolean>;
  stop(): Promise<boolean>;
  /** Espera contada pelo Android, sem depender da tela. Ausente em builds antigos. */
  delay?(ms: number): Promise<boolean>;
  isRunning(): boolean;
  lastError(): string | null;
  ignoresBatteryOptimizations(): boolean;
  addListener(
    event: 'onStop',
    listener: (e: { reason: NativeStopReason }) => void,
  ): { remove(): void };
}

let cached: MonitorNativeModule | null | undefined;

export function monitorNative(): MonitorNativeModule | null {
  if (cached !== undefined) return cached;
  try {
    cached = requireOptionalNativeModule<MonitorNativeModule>('CarcheckMonitor');
  } catch {
    cached = null;
  }
  return cached;
}

/** Para testes. */
export function setMonitorNativeForTests(mod: MonitorNativeModule | null | undefined): void {
  cached = mod;
}

export type { MonitorNativeModule };
