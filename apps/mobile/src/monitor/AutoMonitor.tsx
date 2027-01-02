import { useEffect } from 'react';
import { AppState } from 'react-native';

import { enableNativeAlerts, notificationPermission } from '@/alerts/nativeNotifications';
import { getAlertSettings, subscribeAlertSettings, updateAlertSettings } from '@/alerts/settings';
import { getDriveState, subscribeDrive } from '@/drives/driveRecorder';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';

import { appMonitorDeps } from './appDeps';
import { AutoMonitorController } from './autoMonitorController';
import { getMonitorState, startMonitoring, subscribeMonitor } from './monitor';

/** Pergunta uma vez, na primeira conexão: sem a permissão, nenhum aviso chega dirigindo. */
async function askOnce(): Promise<void> {
  if (preferences().get('monitor.asked') !== null) return;
  preferences().set('monitor.asked', '1');
  // Já concedida ou negada: a preferência que está no app é escolha da pessoa.
  if ((await notificationPermission()) !== 'UNDETERMINED') return;
  if ((await enableNativeAlerts(getAlertSettings().sound)) === 'ENABLED')
    updateAlertSettings({ native: true });
}

/** Liga o "continuar lendo ao dirigir" ao ciclo do app (ADR 0028). */
export function AutoMonitor() {
  const { service } = useObd();
  useEffect(() => {
    const control = new AutoMonitorController(service, {
      enabled: () => getAlertSettings().drivingWatch,
      visible: () => AppState.currentState === 'active',
      monitor: getMonitorState,
      start: async (s) => {
        const outcome = await startMonitoring(s, appMonitorDeps, true);
        if (outcome === 'STARTED') void askOnce().catch(() => undefined);
        return outcome;
      },
    });
    let driving = false;
    const check = () => control.check();
    const offs = [
      service.subscribe(check),
      subscribeMonitor(check),
      subscribeAlertSettings(check),
      subscribeDrive(() => {
        const now = getDriveState().status === 'RECORDING';
        if (now && !driving) control.again();
        driving = now;
      }),
    ];
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') control.again();
    });
    check();
    return () => {
      offs.forEach((off) => off());
      app.remove();
    };
  }, [service]);
  return null;
}
