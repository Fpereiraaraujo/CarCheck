import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getDriveState } from '@/drives/driveRecorder';
import { getMonitorState } from '@/monitor/monitor';
import type { ObdService } from '@/obd/ObdService';
import { useObd } from '@/obd/ObdProvider';
import { scannerClaimed } from '@/obd/scannerLoops';

import { interruptionOf, recordSafetyEvent } from './safetyLog';

/** App fora da tela, sem nada lendo: tempo até fechar o Bluetooth (ADR 0026). */
export const IDLE_CLOSE_MS = 2 * 60_000;

/** Alguém ainda precisa do scanner com o app fora da tela? */
export function scannerInUse(service: ObdService): boolean {
  const s = service.getState();
  return (
    getMonitorState().status === 'RUNNING' ||
    getDriveState().status === 'RECORDING' ||
    scannerClaimed() ||
    Boolean(s.purchaseInspection) ||
    s.diagnostic.status === 'RUNNING' ||
    s.clear.status === 'RUNNING' ||
    s.live.status === 'RUNNING'
  );
}

/** Fecha a conexão parada e registra. Devolve se fechou. */
export function closeIfIdle(service: ObdService, now: number): boolean {
  const { connection, origin } = service.getState();
  if (connection.step !== 'READY' || scannerInUse(service)) return false;
  service.disconnect();
  recordSafetyEvent({ at: now, kind: 'IDLE_CLOSED', origin });
  return true;
}

/**
 * Registra as interrupções da conexão e fecha o Bluetooth esquecido aberto em segundo plano:
 * um link sem uso mantém o adaptador acordado e gasta a bateria do carro.
 */
export function SafetyWatcher() {
  const { service } = useObd();
  useEffect(() => {
    let before = service.getState().connection;
    return service.subscribe(() => {
      const { connection, origin } = service.getState();
      const kind = interruptionOf(before, connection);
      before = connection;
      if (kind) recordSafetyEvent({ at: Date.now(), kind, origin });
    });
  }, [service]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const sub = AppState.addEventListener('change', (s) => {
      stop();
      // Repete: uma viagem ou o monitoramento pode terminar com o app ainda fora da tela.
      if (s === 'background')
        timer = setInterval(() => {
          if (service.getState().connection.step !== 'READY') stop();
          else if (closeIfIdle(service, Date.now())) stop();
        }, IDLE_CLOSE_MS);
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [service]);
  return null;
}
