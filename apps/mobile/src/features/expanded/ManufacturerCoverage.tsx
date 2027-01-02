import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, ExpandRow } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, type IconName } from '@/design-system/tokens';
import type { Car } from '@/vehicle/vehicle';
import {
  hasProbeFamily,
  loadModuleCoverage,
  moduleCoverageForCar,
  type CoverageModule,
} from './moduleCoverage';

const c = copy.manufacturerCoverage;
export function ManufacturerCoverage({ car }: { car: Car | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useStyles();
  const [profiles, setProfiles] = useState(loadModuleCoverage);
  useFocusEffect(
    useCallback(() => {
      setProfiles(loadModuleCoverage());
    }, []),
  );
  const records = moduleCoverageForCar(car, profiles);
  const eligible = hasProbeFamily(car);
  const identified = Boolean(car && car.year !== null && car.engine.trim());
  return (
    <View testID="manufacturer-coverage">
      <ExpandRow
        icon="hardware-chip-outline"
        title={c.title}
        subtitle={
          identified && !eligible ? c.short.off : records.length ? c.short.some : c.short.none
        }
        testID="manufacturer-coverage-toggle"
      >
        {!identified ? (
          <AppText>{c.noCar}</AppText>
        ) : !eligible ? (
          <AppText>{c.unsupported}</AppText>
        ) : (
          <>
            {records.length === 0 ? (
              <AppText>{c.noRecords}</AppText>
            ) : (
              records.map((record) => (
                <View key={`${record.protocol}-${record.method}`} style={styles.record}>
                  <AppText variant="bodyStrong">{c.method[record.method]}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {record.protocol} · {formatDateTime(record.at)}
                  </AppText>
                  {record.observations.map((observation) => (
                    <View key={observation.module} style={styles.module}>
                      <Ionicons
                        name={MODULE_ICONS[observation.module]}
                        size={24}
                        color={
                          observation.readings.includes('DATA')
                            ? colors.telemetry
                            : colors.textSecondary
                        }
                      />
                      <View style={styles.flex}>
                        <AppText variant="bodyStrong">
                          {copy.probe.modules[observation.module]}
                        </AppText>
                        {observation.readings.map((status, index) => (
                          <AppText key={index} variant="caption" color={colors.textSecondary}>
                            {c.attempts[record.method][index]}: {c.statuses[status]}
                          </AppText>
                        ))}
                      </View>
                    </View>
                  ))}
                </View>
              ))
            )}
            {process.env.EXPO_PUBLIC_CARCHECK_STORE === '1' ? (
              <AppText variant="caption" color={colors.textSecondary}>
                {c.storeBlocked}
              </AppText>
            ) : (
              <>
                <Button
                  label={c.openTest}
                  icon="bluetooth-outline"
                  variant="secondary"
                  onPress={() => router.push('/teste-scanner')}
                />
                <AppText variant="caption" color={colors.textSecondary}>
                  {c.openTestHint}
                </AppText>
              </>
            )}
          </>
        )}
        <AppText variant="caption" color={colors.textSecondary}>
          {c.intro}
        </AppText>
      </ExpandRow>
    </View>
  );
}

const MODULE_ICONS: Record<CoverageModule, IconName> = {
  ABS: 'disc-outline',
  SRS: 'shield-outline',
  TCM: 'git-compare-outline',
};

/** Na ordem de `copy.manufacturerCoverage.remaining`. */
const REMAINING_ICONS: readonly IconName[] = [
  'thermometer-outline',
  'speedometer-outline',
  'flame-outline',
  'rocket-outline',
  'water-outline',
  'battery-charging-outline',
];

/** O que ainda não dá para ler em nenhum carro, em blocos, com um motivo só para todos. */
export function RemainingCoverage() {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <ExpandRow
      icon="time-outline"
      title={c.remainingTitle}
      subtitle={c.unavailable}
      testID="expanded-remaining"
    >
      <View style={styles.tiles}>
        {c.remaining.map((name, i) => (
          <View key={name} style={styles.tile}>
            <Ionicons
              name={REMAINING_ICONS[i] ?? 'time-outline'}
              size={20}
              color={colors.textSecondary}
              importantForAccessibility="no"
            />
            <AppText variant="caption" style={styles.flex}>
              {name}
            </AppText>
          </View>
        ))}
      </View>
      <AppText variant="caption" color={colors.textSecondary}>
        {copy.expanded.other}
      </AppText>
    </ExpandRow>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flex: { flex: 1 },
  record: { gap: spacing.sm },
  module: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm + 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
}));
