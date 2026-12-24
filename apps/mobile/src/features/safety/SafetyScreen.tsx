import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  BulletList,
  Button,
  Card,
  Screen,
  SectionTitle,
  StatusRow,
  ExpandRow,
  RowList,
} from '@/design-system/components';
import { formatClock, formatDateTime, nowMs } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import type { StatusTone } from '@/design-system/tokens';
import { useObd } from '@/obd/ObdProvider';
import { carPower, type CarPower } from '@/safety/engineState';
import { unstableScanner, useSafetyLog, type SafetyEvent } from '@/safety/safetyLog';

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

const eventTime = (e: SafetyEvent) =>
  e.origin === 'REAL' ? formatDateTime(e.at) : t.simulated(formatDateTime(e.at));

/** Só horário e motivo: o registro não guarda nome de aparelho nem dado do carro. */
function shareEvents(events: readonly SafetyEvent[]): void {
  const lines = events.map((e) => `- ${eventTime(e)}: ${t.events[e.kind]}`);
  void Share.share({ message: [t.shareTitle, ...lines].join('\n') }).catch(() => undefined);
}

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
  const [openedAt] = useState(nowMs);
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

      {unstableScanner(events, openedAt) ? (
        <Card testID="safety-unstable">
          <SectionTitle icon="alert-circle-outline">{t.unstableTitle}</SectionTitle>
          <AppText>{t.unstableBody}</AppText>
        </Card>
      ) : null}

      <Card>
        <SectionTitle icon="car-outline">{t.parkedTitle}</SectionTitle>
        <AppText color={colors.textSecondary}>{t.parkedBody}</AppText>
        <BulletList items={t.unplug} />
      </Card>

      <RowList inset={16}>
        <ExpandRow title={t.protectTitle}>
          <BulletList items={t.protect} />
        </ExpandRow>
      </RowList>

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
                status={eventTime(e)}
                tone={e.kind === 'BUS_FAULT' ? 'attention' : 'info'}
              />
            ))
        )}
        {events.length ? (
          <Button
            label={t.shareEvents}
            variant="ghost"
            icon="share-outline"
            onPress={() => shareEvents(events)}
            testID="safety-share"
          />
        ) : null}
      </Card>

      <AppText color={colors.textSecondary}>{t.strange}</AppText>
    </Screen>
  );
}
