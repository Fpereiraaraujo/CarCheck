import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import {
  notificationPermission,
  openNotificationSettings,
  requestNotificationPermission,
  type PermissionState,
} from '@/alerts/nativeNotifications';
import { updateAlertSettings } from '@/alerts/settings';
import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  MoreInfo,
  Screen,
  StatusPill,
} from '@/design-system/components';
import { useTheme } from '@/design-system/theme';
import { appMonitorDeps } from '@/monitor/appDeps';
import { startMonitoring, stopMonitoring, useMonitorState } from '@/monitor/monitor';
import { monitorNative } from '@/monitor/nativeMonitor';
import { useObd } from '@/obd/ObdProvider';

import { useGoBack } from '../shared/navigation';

const m = copy.monitor;
const pad = (n: number) => String(n).padStart(2, '0');
const clock = (at: number) => {
  const d = new Date(at);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function openBatterySettings() {
  void Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() =>
    Linking.openSettings().catch(() => undefined),
  );
}

/**
 * Monitoramento em segundo plano (ADR 0019). Um botão para começar e um para parar; com o carro
 * andando, nenhum número aparece (só o estado), para ninguém interagir dirigindo.
 */
export function MonitorScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const { colors } = useTheme();
  const { state, service } = useObd();
  const monitor = useMonitorState();
  const [permission, setPermission] = useState<PermissionState>('UNAVAILABLE');
  const [failed, setFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  const native = monitorNative();
  const ready = state.connection.step === 'READY' && state.mode !== 'UNAVAILABLE';

  useEffect(() => {
    void notificationPermission().then(setPermission);
  }, [monitor.status]);

  const start = async () => {
    setStarting(true);
    setFailed(false);
    const outcome = await requestNotificationPermission();
    if (outcome === 'ENABLED') updateAlertSettings({ native: true });
    setPermission(await notificationPermission());
    const started = await startMonitoring(service, appMonitorDeps);
    setFailed(started === 'START_FAILED');
    setStarting(false);
  };

  const running = monitor.status === 'RUNNING' ? monitor : null;
  const lastEnd = monitor.status === 'OFF' ? monitor.lastEnd : null;

  const idle = !running && !ready && !state.purchaseInspection;
  const canStart = !running && ready && !state.purchaseInspection;

  return (
    <Screen title={m.screenTitle} onBack={goBack} testID="monitor-screen">
      <MoreInfo text={[m.intro, m.readsWhat]} />
      {idle ? (
        <EmptyState icon="eye-outline" title={m.needScanner}>
          <Button label={m.connect} icon="bluetooth" onPress={() => router.push('/conexao')} />
        </EmptyState>
      ) : null}
      {canStart ? (
        <EmptyState icon="eye-outline" title={m.startTitle} body={m.startBody}>
          <Button
            label={m.start}
            icon="pulse-outline"
            disabled={starting}
            onPress={() => void start()}
            testID="monitor-start"
          />
        </EmptyState>
      ) : null}
      {(idle || canStart) && !lastEnd && !failed ? null : (
        <Card>
          {running ? (
            <>
              <StatusPill tone="ok" label={m.running} testID="monitor-running" />
              {running.origin !== 'REAL' ? (
                <AppText color={colors.textSecondary}>{m.demo}</AppText>
              ) : null}
              {running.moving ? (
                <AppText variant="bodyStrong">{m.movingHint}</AppText>
              ) : (
                <AppText color={colors.textSecondary}>
                  {running.lastSampleAt === null
                    ? m.waitingFirst
                    : `${m.runningSince(clock(running.startedAt))} · ${m.lastRead(clock(running.lastSampleAt))}`}
                </AppText>
              )}
              {!running.background ? (
                <AppText color={colors.textSecondary}>{m.foregroundOnly}</AppText>
              ) : null}
              <Button
                label={m.stop}
                icon="stop-circle-outline"
                variant="secondary"
                onPress={() => void stopMonitoring()}
                testID="monitor-stop"
              />
            </>
          ) : state.purchaseInspection ? (
            <AppText>{copy.purchase.inspectionAlert}</AppText>
          ) : null}
          {!running && lastEnd ? (
            <AppText color={colors.textSecondary} testID="monitor-ended">
              {m.ended[lastEnd]}
            </AppText>
          ) : null}
          {failed ? <AppText color={colors.textSecondary}>{m.startFailed}</AppText> : null}
        </Card>
      )}
      {permission === 'DENIED' ? (
        <Card>
          <AppText>{m.permissionDenied}</AppText>
          <Button
            label={copy.notifications.permission.openSettings}
            variant="secondary"
            onPress={openNotificationSettings}
          />
        </Card>
      ) : null}
      {native && !native.ignoresBatteryOptimizations() ? (
        <Card>
          <AppText color={colors.textSecondary}>{m.battery}</AppText>
          <Button label={m.batterySettings} variant="secondary" onPress={openBatterySettings} />
        </Card>
      ) : null}
    </Screen>
  );
}
