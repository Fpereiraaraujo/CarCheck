import type { BatteryRecord } from '@/battery/batteryTest';
import { restingTrend } from '@/battery/batteryTrend';
import { copy } from '@/copy/pt-BR';
import { AppText, Card, SectionTitle, TimeChart } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';

export function BatteryTrendCard({
  records,
  carId,
}: {
  records: readonly BatteryRecord[];
  carId: string | null;
}) {
  const { colors } = useTheme();
  const p = copy.benchmark;
  const points = restingTrend(records, carId);
  const first = points[0];
  const last = points.at(-1);
  return (
    <Card testID="battery-resting-trend">
      <SectionTitle icon="analytics-outline">{p.batteryTitle}</SectionTitle>
      {points.length >= 3 && first && last ? (
        <>
          <TimeChart from={first.at} to={last.at} series={[{ points, color: colors.telemetry }]} />
          <AppText>
            {p.batteryFirst(formatDateTime(first.at), copy.battery.volts(first.value))}
          </AppText>
          <AppText>
            {p.batteryLast(formatDateTime(last.at), copy.battery.volts(last.value))}
          </AppText>
          <AppText variant="bodyStrong">
            {p.batteryChange(
              (last.value - first.value).toFixed(1).replace('.', ','),
              points.length,
            )}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {p.batteryCaveat}
          </AppText>
        </>
      ) : (
        <AppText color={colors.textSecondary}>{p.batteryNeed}</AppText>
      )}
    </Card>
  );
}
