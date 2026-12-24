import { savedScanner } from '@/autoConnect/autoConnect';
import type { ObdService } from '@/obd/ObdService';

import { scheduleTimer } from './timers';

/** Teto de uma tentativa inteira (achar, conectar e preparar o scanner). */
export const RECONNECT_TIMEOUT_MS = 45_000;

/**
 * Uma tentativa de voltar ao último scanner usado (ADR 0028). Usa o mesmo caminho da tela de
 * conexão; nunca conecta em outro aparelho.
 */
export function reconnectOnce(service: ObdService): Promise<boolean> {
  const target = savedScanner();
  if (!target) return Promise.resolve(false);
  return new Promise((resolve) => {
    let asked = false;
    let settled = false;
    let off: () => void = () => undefined;
    let cancelTimer: () => void = () => undefined;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      cancelTimer();
      off();
      resolve(ok);
    };
    const onChange = () => {
      const { connection } = service.getState();
      if (connection.step === 'READY') return finish(connection.device.id === target.id);
      if (connection.step === 'ERROR' || connection.step === 'IDLE') return finish(false);
      if (connection.step !== 'DEVICE_FOUND' || asked) return;
      asked = true;
      if (!connection.devices.some((d) => d.id === target.id)) {
        service.cancel();
        return finish(false);
      }
      service.connect(target.id);
    };
    cancelTimer = scheduleTimer(RECONNECT_TIMEOUT_MS, () => {
      service.cancel();
      finish(false);
    });
    service.startScan();
    off = service.subscribe(onChange);
    onChange();
  });
}
