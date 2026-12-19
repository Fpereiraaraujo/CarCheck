import { ALL_LIVE_READINGS, type LiveRequest } from '@carcheck/obd-core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  Screen,
  SegmentedTabs,
  ChoiceChips,
  StatusPill,
  TimeChart,
} from '@/design-system/components';
import { formatClock, formatNumber, formatReading, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, type StatusTone } from '@/design-system/tokens';
import { AlertRuleCard } from '@/features/live/AlertRuleCard';
import { useGoBack } from '@/features/shared/navigation';
import { useObd } from '@/obd/ObdProvider';
import { shownLiveSensors } from '@/obd/liveSupport';
import { useLiveExtrasWhileFocused, useLiveWhileFocused } from '@/obd/useLiveWhileFocused';
import {
  chartSamples,
  LIVE_UNITS,
  observedInterval,
  SENSOR_WINDOW_MS,
  SENSOR_WINDOWS,
  sensorStats,
  useSensorLog,
  type SensorSample,
  type SensorWindow,
} from '@/obd/sensorLog';

function LegendItem({ color, label }: { color: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

export function isLiveRequest(id: unknown): id is LiveRequest {
  return typeof id === 'string' && (ALL_LIVE_READINGS as readonly string[]).includes(id);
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
  const [compare, setCompare] = useState<LiveRequest | null>(null);
  const connected = state.connection.step === 'READY';

  useLiveWhileFocused(service, connected);
  // Extras (ADR 0010) só são lidos quando estão na tela: este e o comparado.
  useLiveExtrasWhileFocused(service, [id, compare].filter(isLiveRequest));

  if (!isLiveRequest(id)) {
    return (
      <Screen onBack={goBack} testID="sensor-screen">
        <AppText color={colors.textSecondary}>{copy.sensor.notFound}</AppText>
      </Screen>
    );
  }

  const unit = LIVE_UNITS[id];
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
  // Comparação: a outra série usa o mesmo período e o mesmo eixo de tempo, com escala própria.
  const otherAll = compare && compare !== id ? (log.samples[compare] ?? []) : [];
  const end = Math.max(all.at(-1)?.at ?? -Infinity, otherAll.at(-1)?.at ?? -Infinity);
  const start =
    period === 'SESSION'
      ? Math.min(all[0]?.at ?? Infinity, otherAll[0]?.at ?? Infinity)
      : end - SENSOR_WINDOW_MS[period];
  const inRange = (list: readonly SensorSample[]) =>
    list.filter((x) => x.at >= start && x.at <= end);
  const samples = Number.isFinite(end) ? inRange(all) : [];
  const otherSamples = Number.isFinite(end) ? inRange(otherAll) : [];
  const stats = sensorStats(samples);
  const otherStats = sensorStats(otherSamples);
  const interval = observedInterval(samples);
  const otherUnit = compare ? LIVE_UNITS[compare] : null;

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
            {compare && otherUnit ? (
              <View style={styles.legend} testID="sensor-legend">
                <LegendItem
                  color={colors.telemetry}
                  label={`${copy.live.tiles[id]} (${unitLabel(unit)})`}
                />
                <LegendItem
                  color={colors.accent}
                  label={`${copy.live.tiles[compare]} (${unitLabel(otherUnit)})`}
                />
              </View>
            ) : null}
            <View style={styles.chartRow}>
              <View style={styles.axisY}>
                <AppText variant="caption" color={colors.telemetry}>
                  {formatNumber(stats.max, unit)}
                </AppText>
                <AppText variant="caption" color={colors.telemetry}>
                  {formatNumber(stats.min, unit)}
                </AppText>
              </View>
              <View style={styles.flex}>
                <TimeChart
                  from={start}
                  to={end}
                  series={[
                    { points: chartSamples(samples), color: colors.telemetry },
                    ...(compare && otherSamples.length
                      ? [
                          {
                            points: chartSamples(otherSamples),
                            color: colors.accent,
                            testID: 'sensor-compare-series',
                          },
                        ]
                      : []),
                  ]}
                  testID="sensor-timechart"
                />
              </View>
              {compare && otherUnit ? (
                <View style={styles.axisYRight}>
                  <AppText variant="caption" color={colors.accent}>
                    {otherStats ? formatNumber(otherStats.max, otherUnit) : '—'}
                  </AppText>
                  <AppText variant="caption" color={colors.accent}>
                    {otherStats ? formatNumber(otherStats.min, otherUnit) : '—'}
                  </AppText>
                </View>
              ) : null}
            </View>
            <View style={styles.axisX}>
              <AppText variant="caption" color={colors.textSecondary}>
                {formatClock(start)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {formatClock(end)}
              </AppText>
            </View>
            {compare && !otherStats ? (
              <AppText variant="caption" color={colors.textSecondary} testID="sensor-compare-empty">
                {copy.sensor.compareEmpty(copy.live.tiles[compare])}
              </AppText>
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

      <ChoiceChips
        label={copy.sensor.compareLabel}
        options={shownLiveSensors(state, snapshot)
          .filter((r) => r !== id)
          .map((r) => ({
            value: r,
            label: copy.live.tiles[r],
          }))}
        value={compare}
        onChange={setCompare}
        testID="sensor-compare"
      />
      {compare ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.sensor.compareNote}
        </AppText>
      ) : null}

      <AlertRuleCard key={id} sensor={id} />

      <Card testID="sensor-meaning">
        <AppText variant="bodyStrong">{copy.sensor.meaningTitle}</AppText>
        <AppText color={colors.textSecondary}>{copy.sensor.meaning[id]}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.sensor.referenceNote}
        </AppText>
        <Button
          label={copy.ai.intelligence.explain}
          icon="sparkles-outline"
          variant="secondary"
          disabled={live.status === 'PAUSED_MOVING' || live.status === 'PAUSED_NO_SPEED'}
          onPress={() => router.navigate({ pathname: '/ia', params: { foco: `sensor:${id}` } })}
        />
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
  axisYRight: { justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  axisX: { flexDirection: 'row', justifyContent: 'space-between' },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, gap: 2 },
  empty: { gap: spacing.sm },
}));
