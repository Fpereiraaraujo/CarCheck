import { useRouter } from 'expo-router';
import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  BulletList,
  Button,
  Card,
  Screen,
  SectionTitle,
  StatusRow,
} from '@/design-system/components';
import { formatClock, formatDateTime, nowMs } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import type { StatusTone } from '@/design-system/tokens';
import { useObd } from '@/obd/ObdProvider';
import { carPower, type CarPower } from '@/safety/engineState';
import { useSafetyLog } from '@/safety/safetyLog';

import { useGoBack } from '../shared/navigation';

const t = copy.safety;
const SHOWN_EVENTS = 5;
const POWER_TONE: Record<CarPower, StatusTone> = {
  MOVING: 'info',
  ENGINE_ON: 'info',
  READY_TO_DRIVE: 'attention',
  ENGINE_OFF: 'ok',
  UNKNOWN: 'neutral',
};

interface Check {
  power: CarPower;
  volts: number | null;
  at: number;
}

/** Segurança do scanner (ADR 0026): estado agora, encerrar a conexão e como retirar. */
export function SafetyScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const { colors } = useTheme();
  const { state, service } = useObd();
  const events = useSafetyLog();
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [busyNotice, setBusyNotice] = useState(false);
  const { connection } = state;
  const ready = connection.step === 'READY';
  const reading =
    state.diagnostic.status === 'RUNNING' ||
    state.clear.status === 'RUNNING' ||
    Boolean(state.purchaseInspection);

  const run = async () => {
    setChecking(true);
    setBusyNotice(false);
    const sample = await service.readTripSample().catch(() => null);
    const voltage = sample?.status === 'OK' ? await service.readVoltage().catch(() => null) : null;
    setChecking(false);
    if (sample?.status !== 'OK') {
      setCheck(null);
      setBusyNotice(true);
      return;
    }
    const { values } = sample.sample;
    const volts = voltage?.status === 'OK' ? voltage.volts : null;
    setCheck({
      power: carPower({ rpm: values.ENGINE_RPM, speedKmh: values.VEHICLE_SPEED, volts }),
      volts,
      at: nowMs(),
    });
  };

  return (
    <Screen title={t.title} origin={state.origin} onBack={goBack} testID="safety-screen">
      <Card testID="safety-now">
        <SectionTitle icon="shield-checkmark-outline">{t.nowTitle}</SectionTitle>
        <StatusRow
          title={t.connection}
          status={ready ? t.connected(connection.device.name) : t.notConnected}
          tone={ready ? 'ok' : 'neutral'}
          testID="safety-connection"
        />
        {ready && check ? (
          <>
            <StatusRow
              title={t.car}
              status={t.power[check.power]}
              tone={POWER_TONE[check.power]}
              testID={`safety-power-${check.power}`}
            />
            <StatusRow
              title={t.voltage}
              status={check.volts === null ? t.noVoltage : t.volts(check.volts)}
              tone={check.volts === null ? 'neutral' : 'info'}
              testID="safety-voltage"
            />
            <AppText variant="caption" color={colors.textSecondary}>
              {t.checkedAt(formatClock(check.at))}
            </AppText>
          </>
        ) : null}
        {ready && busyNotice ? <AppText accessibilityRole="alert">{t.checkFailed}</AppText> : null}
        {ready ? (
          <>
            <Button
              label={checking ? t.checking : t.check}
              variant="secondary"
              icon="refresh-outline"
              disabled={checking || reading}
              onPress={() => void run()}
              testID="safety-check"
            />
            <Button
              label={t.end}
              icon="power-outline"
              onPress={() => {
                setCheck(null);
                service.disconnect();
              }}
              testID="safety-end"
            />
          </>
        ) : (
          <Button
            label={t.connect}
            variant="secondary"
            icon="bluetooth"
            onPress={() => router.push('/conexao')}
          />
        )}
      </Card>

      <Card>
        <SectionTitle icon="car-outline">{t.parkedTitle}</SectionTitle>
        <AppText color={colors.textSecondary}>{t.parkedBody}</AppText>
        <BulletList items={t.unplug} />
      </Card>

      <Card>
        <SectionTitle icon="lock-closed-outline">{t.protectTitle}</SectionTitle>
        <BulletList items={t.protect} />
      </Card>

      <Card testID="safety-events">
        <SectionTitle icon="time-outline">{t.eventsTitle}</SectionTitle>
        {events.length === 0 ? (
          <AppText color={colors.textSecondary}>{t.noEvents}</AppText>
        ) : (
          events
            .slice(0, SHOWN_EVENTS)
            .map((e) => (
              <StatusRow
                key={`${e.at}-${e.kind}`}
                title={t.events[e.kind]}
                status={
                  e.origin === 'REAL' ? formatDateTime(e.at) : t.simulated(formatDateTime(e.at))
                }
                tone={e.kind === 'BUS_FAULT' ? 'attention' : 'info'}
              />
            ))
        )}
      </Card>

      <AppText color={colors.textSecondary}>{t.strange}</AppText>
    </Screen>
  );
}
