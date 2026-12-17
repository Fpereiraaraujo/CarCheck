import { LIVE_READINGS, type LiveRequest, type Unit } from '@carcheck/obd-core';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  Screen,
  SegmentedTabs,
  Sparkline,
  StatusPill,
} from '@/design-system/components';
import { formatClock, formatNumber, formatReading, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, type StatusTone } from '@/design-system/tokens';
import { useGoBack } from '@/features/shared/navigation';
import { useObd } from '@/obd/ObdProvider';
import {
  chartPoints,
  observedInterval,
  SENSOR_WINDOWS,
  sensorStats,
  useSensorLog,
  windowSamples,
  type SensorWindow,
} from '@/obd/sensorLog';

/** Unidade de cada sensor ao vivo (a mesma que o decodificador do núcleo usa). */
const UNIT_OF: Record<LiveRequest, Unit> = {
  ENGINE_RPM: 'rpm',
  VEHICLE_SPEED: 'km/h',
  COOLANT_TEMP: 'celsius',
  ENGINE_LOAD: 'percent',
  THROTTLE_POS: 'percent',
  CONTROL_MODULE_VOLTAGE: 'volt',
};

export function isLiveRequest(id: unknown): id is LiveRequest {
  return typeof id === 'string' && (LIVE_READINGS as readonly string[]).includes(id);
}

/**
 * Detalhe de um sensor ao vivo (guia visual, tela 05): valor atual, mínimo/máximo/média das
 * leituras válidas, gráfico por período (30 s, 5 min, sessão), o que significa e a origem.
 * Lê só enquanto está aberta, como a aba Ao vivo; trechos sem leitura ficam em branco.
 */
export function SensorDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goBack = useGoBack();
  const router = useRouter();
  const { state, service } = useObd();
  const { colors } = useTheme();
  const styles = useStyles();
  const log = useSensorLog();
  const [period, setPeriod] = useState<SensorWindow>('30S');
  const connected = state.connection.step === 'READY';

  useFocusEffect(
    useCallback(() => {
      if (!connected) return undefined;
      service.startLive();
      return () => service.stopLive();
    }, [service, connected]),
  );

  if (!isLiveRequest(id)) {
    return (
      <Screen onBack={goBack} testID="sensor-screen">
        <AppText color={colors.textSecondary}>{copy.sensor.notFound}</AppText>
      </Screen>
    );
  }

  const unit = UNIT_OF[id];
  const live = state.live;
  const snapshot =
    live.status === 'RUNNING' ||
    live.status === 'PAUSED_MOVING' ||
    live.status === 'PAUSED_NO_SPEED'
      ? live.snapshot
      : null;
  const reading = snapshot?.readings[id];
  const all = log.samples[id] ?? [];
  const lastValid = [...all].reverse().find((s) => s.value !== null);
  const samples = windowSamples(all, period);
  const stats = sensorStats(samples);
  const interval = observedInterval(samples);
  const points = chartPoints(samples);
  const first = samples[0];
  const last = samples.at(-1);

  const running = live.status === 'RUNNING';
  const paused = live.status === 'PAUSED_MOVING' || live.status === 'PAUSED_NO_SPEED';
  const pill: { tone: StatusTone; label: string } = !connected
    ? { tone: 'neutral', label: copy.live.statusOffline }
    : running
      ? { tone: 'ok', label: copy.live.statusLive }
      : paused
        ? { tone: 'attention', label: copy.live.statusPaused }
        : { tone: 'neutral', label: copy.live.statusStopped };

  // Valor grande: a leitura atual; sem ela, a última válida da sessão (marcada como antiga).
  const current =
    reading?.status === 'OK' && running
      ? { value: reading.value, at: reading.at, old: false }
      : lastValid && lastValid.value !== null
        ? { value: lastValid.value, at: lastValid.at, old: true }
        : null;
  const fallbackText = reading ? formatReading(reading).text : copy.common.notRequested;
  const name = copy.result.readings[id] ?? copy.live.tiles[id];

  const footer = !connected ? undefined : running ||
    (live.status === 'PAUSED_MOVING' && live.resuming) ? (
    <Button label={copy.live.stop} variant="secondary" onPress={() => service.stopLive()} />
  ) : live.status !== 'FAILED' ? (
    <Button label={copy.live.resume} onPress={() => service.startLive()} />
  ) : undefined;

  const source =
    state.origin === 'SIMULATED'
      ? copy.sensor.sourceSimulated
      : state.origin === 'REPLAY'
        ? copy.sensor.sourceReplay
        : copy.sensor.source;

  return (
    <Screen origin={state.origin} onBack={goBack} footer={footer} testID="sensor-screen">
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="title" accessibilityRole="header">
            {copy.live.tiles[id]}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {copy.sensor.parkedOnly}
          </AppText>
        </View>
        <StatusPill tone={pill.tone} label={pill.label} testID="sensor-status" />
      </View>

      <Card testID="sensor-current">
        <View
          accessible
          accessibilityLabel={`${name}: ${
            current ? `${formatNumber(current.value, unit)} ${unitLabel(unit)}` : fallbackText
          }`}
          style={styles.valueRow}
        >
          <AppText variant="hero" color={current && !current.old ? colors.telemetry : colors.text}>
            {current ? formatNumber(current.value, unit) : '—'}
          </AppText>
          <AppText variant="subtitle" color={colors.textSecondary}>
            {current ? unitLabel(unit) : fallbackText}
          </AppText>
        </View>
        {current ? (
          <AppText
            variant="caption"
            color={current.old ? colors.textSecondary : colors.telemetry}
            testID={current.old ? 'sensor-old' : 'sensor-fresh'}
          >
            {current.old
              ? `${copy.live.lastValid} · ${formatClock(current.at)}`
              : `● ${copy.live.updatedAt(formatClock(current.at))}`}
          </AppText>
        ) : null}
      </Card>

      <SegmentedTabs
        label={copy.sensor.windowsLabel}
        options={SENSOR_WINDOWS.map((w) => ({ value: w, label: copy.sensor.windows[w] }))}
        value={period}
        onChange={setPeriod}
        testID="sensor-window"
      />

      <Card testID="sensor-chart">
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.sensor.windowCaption[period]}
        </AppText>
        {stats && stats.valid >= 2 ? (
          <>
            <View style={styles.chartRow}>
              <View style={styles.flex}>
                <Sparkline values={points} color={colors.telemetry} height={140} />
              </View>
              <View style={styles.axisY}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {formatNumber(stats.max, unit)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {formatNumber(stats.min, unit)}
                </AppText>
              </View>
            </View>
            {first && last ? (
              <View style={styles.axisX}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {formatClock(first.at)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {formatClock(last.at)}
                </AppText>
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.empty}>
            <AppText color={colors.textSecondary} testID="sensor-empty">
              {connected ? copy.sensor.noSamples : copy.live.notConnected}
            </AppText>
            {connected && !running ? (
              <Button
                label={copy.common.tryAgain}
                variant="secondary"
                onPress={() => service.startLive()}
                testID="sensor-retry"
              />
            ) : !connected ? (
              <Button
                label={copy.live.connect}
                variant="secondary"
                onPress={() => router.push('/conexao')}
              />
            ) : null}
          </View>
        )}
        {stats ? (
          <>
            <View style={styles.stats} testID="sensor-stats">
              {(
                [
                  ['min', copy.sensor.min, stats.min],
                  ['avg', copy.sensor.average, stats.average],
                  ['max', copy.sensor.max, stats.max],
                ] as const
              ).map(([key, label, value]) => (
                <View
                  key={key}
                  style={styles.stat}
                  accessible
                  accessibilityLabel={`${label}: ${formatNumber(value, unit)} ${unitLabel(unit)}`}
                  testID={`sensor-${key}`}
                >
                  <AppText variant="label" color={colors.textSecondary}>
                    {label}
                  </AppText>
                  <AppText variant="subtitle">
                    {formatNumber(value, unit)}
                    <AppText variant="caption" color={colors.textSecondary}>
                      {` ${unitLabel(unit)}`}
                    </AppText>
                  </AppText>
                </View>
              ))}
            </View>
            <AppText variant="caption" color={colors.textSecondary} testID="sensor-count">
              {copy.sensor.validCount(stats.valid, stats.missing)}
            </AppText>
          </>
        ) : null}
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.sensor.gapsNote}
        </AppText>
      </Card>

      <Card testID="sensor-meaning">
        <AppText variant="bodyStrong">{copy.sensor.meaningTitle}</AppText>
        <AppText color={colors.textSecondary}>{copy.sensor.meaning[id]}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.sensor.referenceNote}
        </AppText>
      </Card>

      <Card testID="sensor-source">
        <AppText variant="bodyStrong">{copy.sensor.sourceTitle}</AppText>
        <AppText color={colors.textSecondary}>{source}</AppText>
        <AppText variant="caption" color={colors.accent} testID="sensor-interval">
          {interval !== null
            ? copy.sensor.interval((interval / 1000).toFixed(1).replace('.', ','))
            : copy.sensor.intervalUnknown}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.sensor.sessionOnly}
        </AppText>
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, flexWrap: 'wrap' },
  chartRow: { flexDirection: 'row', gap: spacing.sm },
  axisY: { justifyContent: 'space-between', alignItems: 'flex-end', paddingVertical: 2 },
  axisX: { flexDirection: 'row', justifyContent: 'space-between' },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, gap: 2 },
  empty: { gap: spacing.sm },
}));
