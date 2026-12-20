import { monitorNative } from './nativeMonitor';

/**
 * Temporizadores do monitoramento em segundo plano (ADR 0019). O React Native dispara o
 * `setTimeout` pelos quadros da tela (Choreographer), e a Samsung para esses quadros segundos
 * depois de o app sair da tela, mesmo com a tarefa headless ativa. Enquanto o monitoramento está
 * ligado, cada espera também é marcada no Android (Handler); vale a que disparar primeiro.
 */
let active = false;

export function setBackgroundTimers(on: boolean): void {
  active = on;
}

export function scheduleTimer(ms: number, fn: () => void): () => void {
  let settled = false;
  const fire = () => {
    if (settled) return;
    settled = true;
    clearTimeout(handle);
    fn();
  };
  const handle = setTimeout(fire, ms);
  if (active) {
    // Build antigo, sem `delay`: fica só o setTimeout.
    void monitorNative()
      ?.delay?.(ms)
      .then(fire, () => undefined);
  }
  return () => {
    settled = true;
    clearTimeout(handle);
  };
}
