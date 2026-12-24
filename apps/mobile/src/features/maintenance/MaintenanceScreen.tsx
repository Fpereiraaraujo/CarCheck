import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ListRow,
  Meter,
  RowList,
  Screen,
} from '@/design-system/components';
import { formatThousands, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useDrives } from '@/drives/driveStore';
import { estimateOdometer } from '@/drives/odometerEstimate';
import { useExpenses } from '@/expenses/expenses';
import {
  carStatus,
  isHidden,
  MAINTENANCE_ITEMS,
  useMaintenance,
  type DueStatus,
} from '@/maintenance/maintenance';
import { forecastByUsage, kmPerDay } from '@/maintenance/usage';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { CarRecordCard } from './CarRecordCard';
import { RemindersCard } from './RemindersCard';
import { ITEM_ICONS, usedFraction } from './maintenanceIcons';
import { intervalText, remainingText, STATUS_TONE, statusLines } from './maintenanceText';

const m = copy.maintenance;

/** Lista de itens de manutenção do carro ativo, os mais urgentes primeiro. */
export function MaintenanceScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const car = useVehicle();
  const data = useMaintenance();
  const [now] = useState(nowMs);
  const drives = useDrives(car?.id ?? null);
  const expenses = useExpenses();

  if (!car)
    return (
      <Screen title={m.title} onBack={goBack} testID="maintenance-screen">
        <EmptyState icon="construct-outline" title={m.needCar} testID="maintenance-need-car">
          <Button label={copy.home.tiles.vehicle} onPress={() => router.navigate('/meu-carro')} />
        </EmptyState>
      </Screen>
    );

  const items = carStatus(data.cars[car.id], car.odometerKm, now);
  const rate = kmPerDay(car, expenses, data.logs, now);
  const estimate = estimateOdometer(car, drives);
  const count = (status: DueStatus) => items.filter((i) => i.status === status).length;
  const overdue = count('OVERDUE');
  const soon = count('SOON');
  const headTone = overdue ? 'serious' : soon ? 'attention' : count('OK') ? 'ok' : 'neutral';
  const hiddenItems = MAINTENANCE_ITEMS.filter((i) => isHidden(data.cars[car.id], i));
  return (
    <Screen title={m.title} onBack={goBack} testID="maintenance-screen">
      <View style={styles.head}>
        <AppText variant="display" color={statusPalette[headTone].foreground}>
          {overdue
            ? m.headOverdue(overdue)
            : soon
              ? m.headSoon(soon)
              : count('OK')
                ? m.headOk
                : m.headEmpty}
        </AppText>
        <AppText color={colors.textSecondary}>
          {[
            vehicleName(car),
            car.odometerKm !== null ? `${formatThousands(car.odometerKm)} km` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
      </View>
      {car.odometerKm === null ? (
        <Card>
          <AppText testID="maintenance-need-odometer">{m.needOdometer}</AppText>
        </Card>
      ) : null}
      {estimate ? (
        <Card testID="maintenance-odometer-estimate">
          <AppText>
            {copy.garage.odometerEstimate(
              formatThousands(estimate.drivenKm),
              formatThousands(estimate.km),
            )}
          </AppText>
          <Button
            label={copy.garage.odometerUpdate}
            variant="secondary"
            onPress={() => router.navigate('/meu-carro')}
          />
        </Card>
      ) : null}
      <RowList>
        {items.map((s) => {
          const name = m.items[s.item].name;
          const lines = statusLines(s, forecastByUsage(s, car.odometerAt, rate, now), now);
          const tone = statusPalette[STATUS_TONE[s.status]].foreground;
          const used = usedFraction(s);
          return (
            <ListRow
              key={s.item}
              icon={ITEM_ICONS[s.item]}
              title={name}
              subtitle={[
                s.status === 'OK' && remainingText(s) ? '' : m.status[s.status],
                remainingText(s),
              ]
                .filter(Boolean)
                .join(' · ')}
              subtitleColor={s.status === 'OVERDUE' || s.status === 'SOON' ? tone : undefined}
              below={used !== null ? <Meter fraction={used} color={tone} /> : null}
              accessibilityLabel={`${name}: ${m.status[s.status]}. ${lines.join('. ')}. ${intervalText(s.interval)}`}
              onPress={() =>
                router.push({ pathname: '/manutencao/[item]', params: { item: s.item } })
              }
              testID={`maintenance-item-${s.item}`}
            />
          );
        })}
      </RowList>
      <AppText variant="caption" color={colors.textSecondary} testID="maintenance-generic-warning">
        {m.genericWarning}
      </AppText>
      {hiddenItems.length ? (
        <View style={styles.section} testID="maintenance-hidden">
          <AppText variant="label" color={colors.textSecondary} accessibilityRole="header">
            {m.hiddenTitle}
          </AppText>
          <RowList>
            {hiddenItems.map((i) => (
              <ListRow
                key={i}
                icon="eye-off-outline"
                title={m.items[i].name}
                onPress={() => router.push({ pathname: '/manutencao/[item]', params: { item: i } })}
                testID={`maintenance-hidden-${i}`}
              />
            ))}
          </RowList>
        </View>
      ) : null}
      <CarRecordCard car={car} />
      <RemindersCard body={m.remindersBody} />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  head: { gap: 2 },
  section: { gap: spacing.sm },
}));
