import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import { AppText, Button, Card, Screen } from '@/design-system/components';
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
        <Card>
          <AppText>{recording ? d.hiddenWhileDriving : d.empty}</AppText>
        </Card>
      </Screen>
    );

  const total = drive.endedAt - drive.startedAt;
  const avg = drive.movingMs > 0 ? drive.km / (drive.movingMs / 3_600_000) : null;
  const rows: [string, string][] = [
    [d.distance, d.km(drive.km)],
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
      <AppText variant="bodyStrong">{formatDateTime(drive.startedAt)}</AppText>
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
      <Card testID="drive-numbers">
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <AppText style={styles.flex}>{label}</AppText>
            <AppText variant="bodyStrong">{value}</AppText>
          </View>
        ))}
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
      </Card>
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.drivingStyle.title}
        </AppText>
        <StyleBreakdown style={drive.style} km={drive.km} idleLiters={drive.idleLiters} />
      </Card>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
}));
