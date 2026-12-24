import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getDriveState } from '@/drives/driveRecorder';
import { getMonitorState } from '@/monitor/monitor';
import type { ObdService } from '@/obd/ObdService';
import { useObd } from '@/obd/ObdProvider';
import { backgroundWait } from '@/monitor/timers';
import { scannerClaimed } from '@/obd/scannerLoops';

import { interruptionOf, recordSafetyEvent } from './safetyLog';

/** App fora da tela, sem nada lendo: tempo até fechar o Bluetooth (ADR 0026). */
export const IDLE_CLOSE_MS = 2 * 60_000;

/**
 * Alguém ainda precisa do scanner com o app fora da tela? O Ao vivo não conta: ninguém está
 * olhando, e sem o monitoramento o Android congela a leitura dele com o Bluetooth aberto. A
 * gravação de sessão, se houver, é guardada quando a conexão fecha.
 */
function neededInBackground(service: ObdService): boolean {
  const s = service.getState();
  return (
    getMonitorState().status === 'RUNNING' ||
    getDriveState().status === 'RECORDING' ||
    scannerClaimed() ||
    Boolean(s.purchaseInspection) ||
    s.diagnostic.status === 'RUNNING' ||
    s.clear.status === 'RUNNING'
  );
}

/** Alguém está usando o scanner agora? */
export function scannerInUse(service: ObdService): boolean {
  return neededInBackground(service) || service.getState().live.status === 'RUNNING';
}

/** Fecha a conexão parada e registra. Devolve se fechou. */
export function closeIfIdle(service: ObdService, now: number): boolean {
  const { connection, origin } = service.getState();
  if (connection.step !== 'READY' || neededInBackground(service)) return false;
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
    let stop: () => void = () => undefined;
    const watch = () => {
      stop = backgroundWait(IDLE_CLOSE_MS, () => {
        if (service.getState().connection.step !== 'READY') return;
        // Repete: uma viagem ou o monitoramento pode terminar com o app ainda fora da tela.
        if (!closeIfIdle(service, Date.now())) watch();
      });
    };
    const sub = AppState.addEventListener('change', (s) => {
      stop();
      if (s === 'background') watch();
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [service]);
  return null;
}
