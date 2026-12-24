import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { copy } from '@/copy/pt-BR';
import { AppText, Card, NavRow } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { vehicleName, type Car } from '@/vehicle/vehicle';
import { hasProbeFamily, loadModuleCoverage, moduleCoverageForCar } from './moduleCoverage';

const c = copy.manufacturerCoverage;
export function ManufacturerCoverage({ car }: { car: Car | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [profiles, setProfiles] = useState(loadModuleCoverage);
  useFocusEffect(
    useCallback(() => {
      setProfiles(loadModuleCoverage());
    }, []),
  );
  const records = moduleCoverageForCar(car, profiles);
  const eligible = hasProbeFamily(car);
  return (
    <Card testID="manufacturer-coverage">
      <AppText variant="subtitle" accessibilityRole="header">
        {c.title}
      </AppText>
      {car ? (
        <AppText variant="bodyStrong">
          {vehicleName(car)} · {copy.expanded.engine(car.engine)}
        </AppText>
      ) : null}
      <AppText variant="caption" color={colors.textSecondary}>
        {c.intro}
      </AppText>
      {!car || car.year === null || !car.engine.trim() ? (
        <AppText>{c.noCar}</AppText>
      ) : !eligible ? (
        <AppText>{c.unsupported}</AppText>
      ) : (
        <>
          {records.length === 0 ? (
            <AppText>{c.noRecords}</AppText>
          ) : (
            records.map((record) => (
              <View
                key={`${record.protocol}-${record.method}`}
                style={{
                  gap: spacing.sm,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                  paddingTop: spacing.sm,
                }}
              >
                <AppText variant="bodyStrong">{c.method[record.method]}</AppText>
                <AppText variant="caption">
                  {record.protocol} · {formatDateTime(record.at)}
                </AppText>
                {record.observations.map((observation) => (
                  <View key={observation.module} style={{ gap: spacing.xs }}>
                    <AppText variant="bodyStrong">{copy.probe.modules[observation.module]}</AppText>
                    {observation.readings.map((status, index) => (
                      <AppText key={index} variant="caption" color={colors.textSecondary}>
                        {c.attempts[record.method][index]}: {c.statuses[status]}
                      </AppText>
                    ))}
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
            <NavRow
              icon="bluetooth-outline"
              title={c.openTest}
              subtitle={c.openTestHint}
              onPress={() => router.push('/teste-scanner')}
            />
          )}
        </>
      )}
      <AppText variant="bodyStrong">{c.remainingTitle}</AppText>
      {c.remaining.map((name) => (
        <View key={name} style={{ gap: spacing.xs }}>
          <AppText>{name}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {c.unavailable}
          </AppText>
        </View>
      ))}
    </Card>
  );
}
