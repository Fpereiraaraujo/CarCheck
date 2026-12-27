import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import { AppText, Button, Card, EmptyState, Screen, StatRow } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useDriveState } from '@/drives/driveRecorder';
import { removeDrive, useDrives } from '@/drives/driveStore';
import { gpsAvailable } from '@/native/location';
import { useVehicle } from '@/vehicle/vehicle';

import { formatDecimal } from '../expenses/expenseForm';
import { useGoBack } from '../shared/navigation';
import { RouteMap } from './RouteMap';
import { StyleBreakdown } from './StyleBreakdown';

const d = copy.drives;
/** Falhas curtas de leitura não mudam o resumo. */
const MISSED_SHOWN_MS = 60_000;

export function DriveDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const car = useVehicle();
  const drive = useDrives(car?.id ?? null).find((x) => x.id === id);
  const recording = useDriveState().status === 'RECORDING';

  if (!drive || recording)
    return (
      <Screen title={d.detailTitle} onBack={goBack} testID="drive-detail">
        <EmptyState icon="map-outline" title={recording ? d.hiddenWhileDriving : d.empty} />
      </Screen>
    );

  const total = drive.endedAt - drive.startedAt;
  const avg = drive.movingMs > 0 ? drive.km / (drive.movingMs / 3_600_000) : null;
  const rows: [string, string][] = [
    [d.totalTime, d.duration(total)],
    [d.movingTime, d.duration(drive.movingMs)],
    [d.idleTime, d.duration(drive.idleMs)],
  ];
  if (avg !== null) rows.push([d.avgSpeed, d.kmh(avg)]);
  if (drive.maxSpeed !== null) rows.push([d.maxSpeed, d.kmh(drive.maxSpeed)]);
  if (drive.liters !== null) rows.push([d.fuelUsed, d.liters(drive.liters)]);
  if (drive.kmPerL !== null) rows.push([d.consumption, d.kmPerL(formatDecimal(drive.kmPerL))]);

  return (
    <Screen title={d.detailTitle} origin={drive.origin} onBack={goBack} testID="drive-detail">
      <View style={styles.head}>
        <AppText style={styles.number}>{d.km(drive.km)}</AppText>
        <AppText color={colors.textSecondary}>{formatDateTime(drive.startedAt)}</AppText>
      </View>
      {drive.origin === 'SIMULATED' ? (
        <AppText color={colors.textSecondary}>{d.simulated}</AppText>
      ) : null}
      {drive.route || gpsAvailable() ? (
        <Card>
          <AppText variant="subtitle" accessibilityRole="header">
            {d.routeTitle}
          </AppText>
          {drive.route ? (
            <RouteMap route={drive.route} />
          ) : (
            <AppText color={colors.textSecondary}>{d.noRoute}</AppText>
          )}
        </Card>
      ) : null}
      <View style={styles.numbers} testID="drive-numbers">
        <StatRow items={rows.map(([label, value]) => ({ label, value }))} />
        {drive.liters === null ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {d.noFuel}
          </AppText>
        ) : (
          <AppText variant="caption" color={colors.textSecondary}>
            {d.estimateNote}
          </AppText>
        )}
        {drive.fuelAssumed && drive.liters !== null ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {d.fuelAssumed}
          </AppText>
        ) : null}
        {(drive.missedMs ?? 0) >= MISSED_SHOWN_MS ? (
          <AppText color={colors.textSecondary} testID="drive-missed">
            {d.missed(d.duration(drive.missedMs ?? 0))}
          </AppText>
        ) : null}
        <AppText variant="caption" color={colors.textSecondary}>
          {d.ends[drive.end]}
        </AppText>
      </View>
      <View style={styles.style}>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.drivingStyle.title}
        </AppText>
        <StyleBreakdown style={drive.style} km={drive.km} idleLiters={drive.idleLiters} />
      </View>
      <Button
        label={d.remove}
        variant="ghost"
        onPress={() =>
          confirmDestructive(d.removeTitle, d.removeBody, () => {
            removeDrive(drive.id);
            goBack();
          })
        }
      />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  style: { gap: spacing.md },
  head: { gap: 2 },
  number: { fontSize: 40, lineHeight: 48, fontWeight: '600', fontVariant: ['tabular-nums'] },
  numbers: { gap: spacing.sm },
}));
