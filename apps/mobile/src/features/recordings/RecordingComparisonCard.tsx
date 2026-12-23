import { ALL_LIVE_READINGS, type LiveRequest } from '@carcheck/obd-core';
import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { AppText, Card, ChoiceChips, TimeChart } from '@/design-system/components';
import { formatNumber, unitLabel } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import type { LiveRecording } from '@/obd/liveRecording';
import { chartSamples, LIVE_UNITS, sensorStats } from '@/obd/sensorLog';

/** Compara séries da mesma sessão e horário, mantendo a escala própria de cada unidade. */
export function RecordingComparisonCard({ recording }: { recording: LiveRecording }) {
  const { colors } = useTheme();
  const p = copy.benchmark;
  const options = ALL_LIVE_READINGS.filter(
    (r) => (sensorStats(recording.samples[r] ?? [])?.valid ?? 0) >= 2,
  ).map((r) => ({ value: r, label: copy.live.tiles[r] }));
  const [first, setFirst] = useState<LiveRequest | null>(null);
  const [second, setSecond] = useState<LiveRequest | null>(null);
  if (options.length < 2) return null;
  const a = options.find((o) => o.value === first)?.value ?? null;
  const b = options.find((o) => o.value === second && o.value !== a)?.value ?? null;
  const chosen = [a, b].filter((r): r is LiveRequest => r !== null);
  const series = chosen.map((r, index) => ({
    color: index === 0 ? colors.telemetry : colors.accent,
    points: chartSamples(recording.samples[r] ?? [], Number.MAX_SAFE_INTEGER),
  }));
  return (
    <Card testID="recording-comparison">
      <AppText variant="subtitle">{p.sensorCompare}</AppText>
      <ChoiceChips
        label={p.sensorFirst}
        options={options}
        value={a}
        onChange={(r) => {
          setFirst(r);
          if (r === second) setSecond(null);
        }}
        testID="compare-first"
      />
      <ChoiceChips
        label={p.sensorSecond}
        options={options.filter((o) => o.value !== a)}
        value={b}
        onChange={setSecond}
        testID="compare-second"
      />
      {chosen.length === 2 ? (
        <>
          <TimeChart
            from={recording.startedAt}
            to={recording.endedAt}
            series={series}
            testID="compare-graph"
          />
          {chosen.map((r, index) => {
            const stats = sensorStats(recording.samples[r] ?? []);
            if (!stats) return null;
            const unit = LIVE_UNITS[r];
            return (
              <AppText key={r} color={series[index]?.color ?? colors.text}>
                {`${copy.live.tiles[r]}: ${formatNumber(stats.min, unit)} – ${formatNumber(stats.max, unit)} ${unitLabel(unit)}`}
              </AppText>
            );
          })}
          <AppText variant="caption" color={colors.textSecondary}>
            {p.sensorScale}
          </AppText>
        </>
      ) : (
        <AppText color={colors.textSecondary}>{p.sensorSelect}</AppText>
      )}
    </Card>
  );
}
