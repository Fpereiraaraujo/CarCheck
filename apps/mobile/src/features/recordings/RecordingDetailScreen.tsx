import { ALL_LIVE_READINGS } from '@carcheck/obd-core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen, TimeChart } from '@/design-system/components';
import { useConfirmDestructive } from '@/design-system/confirm';
import { formatClock, formatDateTime, formatNumber, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { deleteRecording, recordingCsv, useRecordings } from '@/obd/liveRecording';
import { chartSamples, LIVE_UNITS, observedInterval, sensorStats } from '@/obd/sensorLog';

import { shareConversation } from '../scannerTest/shareConversation';
import { useGoBack } from '../shared/navigation';
import { recordingDuration } from './RecordingsScreen';
import { RecordingComparisonCard } from './RecordingComparisonCard';

/** Uma sessão gravada: duração, como terminou e, por sensor, gráfico e mín/méd/máx. */
export function RecordingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const { colors } = useTheme();
  const styles = useStyles();
  const rec = useRecordings().find((r) => r.id === id);
  const [exportFailed, setExportFailed] = useState(false);

  if (!rec) {
    return (
      <Screen title={copy.recording.detailTitle} onBack={goBack} testID="recording-screen">
        <Card>
          <AppText>{copy.recording.notFound}</AppText>
        </Card>
      </Screen>
    );
  }

  const exportCsv = async () => {
    // Hora local no nome do arquivo (a mesma que a pessoa vê na tela).
    const d = new Date(rec.startedAt);
    const p2 = (n: number) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}`;
    const outcome = await shareConversation(
      recordingCsv(rec),
      `raiox-motor-sessao-${stamp}.csv`,
      copy.recording.exportDialog,
      'text/csv',
    );
    setExportFailed(outcome === 'FAILED');
  };

  return (
    <Screen
      title={copy.recording.detailTitle}
      origin={rec.origin}
      onBack={goBack}
      testID="recording-screen"
      footer={
        <Button
          label={copy.recording.exportCsv}
          icon="download-outline"
          onPress={() => void exportCsv()}
          testID="recording-export"
        />
      }
    >
      <Card>
        <AppText variant="bodyStrong">{formatDateTime(rec.startedAt)}</AppText>
        {rec.carName ? <AppText color={colors.textSecondary}>{rec.carName}</AppText> : null}
        <AppText color={colors.textSecondary} testID="recording-duration">
          {`${copy.recording.duration}: ${recordingDuration(rec)} (${formatClock(rec.startedAt)}–${formatClock(rec.endedAt)})`}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.recording.ends[rec.end]}
        </AppText>
      </Card>

      <RecordingComparisonCard recording={rec} key={rec.id} />

      <AppText variant="subtitle" accessibilityRole="header">
        {copy.recording.sensorsTitle}
      </AppText>
      {ALL_LIVE_READINGS.filter((r) => rec.samples[r]?.length).map((r) => {
        const samples = rec.samples[r] ?? [];
        const stats = sensorStats(samples);
        const interval = observedInterval(samples);
        const unit = LIVE_UNITS[r];
        const u = unitLabel(unit);
        return (
          <Card key={r} testID={`recording-sensor-${r}`}>
            <AppText variant="bodyStrong">{copy.live.tiles[r]}</AppText>
            {stats ? (
              <>
                {stats.valid >= 2 ? (
                  <View style={styles.chartRow}>
                    <View style={styles.flex}>
                      <TimeChart
                        from={rec.startedAt}
                        to={rec.endedAt}
                        series={[{ points: chartSamples(samples), color: colors.telemetry }]}
                        height={90}
                      />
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
                ) : null}
                <AppText
                  accessibilityLabel={`${copy.sensor.min} ${formatNumber(stats.min, unit)} ${u}, ${copy.sensor.average} ${formatNumber(stats.average, unit)} ${u}, ${copy.sensor.max} ${formatNumber(stats.max, unit)} ${u}`}
                >
                  {`${copy.sensor.min} ${formatNumber(stats.min, unit)} · ${copy.sensor.average} ${formatNumber(stats.average, unit)} · ${copy.sensor.max} ${formatNumber(stats.max, unit)} ${u}`}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {copy.sensor.validCount(stats.valid, stats.missing)}
                  {interval !== null
                    ? ` · ${copy.sensor.interval((interval / 1000).toFixed(1).replace('.', ','))}`
                    : ''}
                </AppText>
              </>
            ) : (
              <AppText color={colors.textSecondary}>{copy.recording.noValid}</AppText>
            )}
          </Card>
        );
      })}

      <AppText variant="caption" color={colors.textSecondary}>
        {copy.sensor.gapsNote}
      </AppText>
      <AppText variant="caption" color={colors.textSecondary}>
        {copy.recording.csvNote}
      </AppText>
      {exportFailed ? (
        <AppText color={colors.textSecondary} testID="recording-export-failed">
          {copy.recording.exportFailed}
        </AppText>
      ) : null}
      <Button
        label={copy.recording.remove}
        variant="ghost"
        onPress={() =>
          confirmDestructive(copy.recording.removeTitle, copy.recording.removeBody, () => {
            deleteRecording(rec.id);
            goBack();
          })
        }
        testID="recording-remove"
      />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  chartRow: { flexDirection: 'row', gap: spacing.sm },
  axisY: { justifyContent: 'space-between', alignItems: 'flex-end' },
}));
