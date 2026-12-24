import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, MoreInfo, Screen, StatusBadge } from '@/design-system/components';
import { formatThousands, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch } from '@/design-system/tokens';
import { useDrives } from '@/drives/driveStore';
import { estimateOdometer } from '@/drives/odometerEstimate';
import { useExpenses } from '@/expenses/expenses';
import {
  carStatus,
  getMaintenance,
  isHidden,
  MAINTENANCE_ITEMS,
  useMaintenance,
} from '@/maintenance/maintenance';
import {
  disableReminders,
  enableReminders,
  remindersEnabled,
  type EnableOutcome,
} from '@/maintenance/reminders';
import { forecastByUsage, kmPerDay } from '@/maintenance/usage';
import { getGarage, useVehicle, vehicleName } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { intervalText, STATUS_TONE, statusLines } from './maintenanceText';

const m = copy.maintenance;

/** Lista de itens de manutenção do carro ativo, os mais urgentes primeiro. */
export function MaintenanceScreen() {
  const { colors } = useTheme();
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
        <Card>
          <AppText testID="maintenance-need-car">{m.needCar}</AppText>
          <Button label={copy.home.tiles.vehicle} onPress={() => router.navigate('/meu-carro')} />
        </Card>
      </Screen>
    );

  const items = carStatus(data.cars[car.id], car.odometerKm, now);
  const rate = kmPerDay(car, expenses, data.logs, now);
  const estimate = estimateOdometer(car, drives);
  const hiddenItems = MAINTENANCE_ITEMS.filter((i) => isHidden(data.cars[car.id], i));
  return (
    <Screen title={m.title} onBack={goBack} testID="maintenance-screen">
      <AppText variant="bodyStrong">{vehicleName(car)}</AppText>
      <MoreInfo text={m.intro} />
      <Card>
        <AppText variant="caption" testID="maintenance-generic-warning">
          {m.genericWarning}
        </AppText>
      </Card>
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
      {items.map((s) => {
        const name = m.items[s.item].name;
        const lines = statusLines(s, forecastByUsage(s, car.odometerAt, rate, now), now);
        return (
          <Pressable
            key={s.item}
            accessibilityRole="button"
            accessibilityLabel={`${name}: ${m.status[s.status]}. ${lines.join('. ')}`}
            onPress={() =>
              router.push({ pathname: '/manutencao/[item]', params: { item: s.item } })
            }
            style={({ pressed }) => [
              styles.item,
              pressed && { backgroundColor: colors.primarySoft },
            ]}
            testID={`maintenance-item-${s.item}`}
          >
            <View style={styles.itemHead}>
              <AppText variant="bodyStrong" style={styles.flex}>
                {name}
              </AppText>
              <StatusBadge tone={STATUS_TONE[s.status]} label={m.status[s.status]} />
            </View>
            {lines.map((l, i) => (
              <AppText key={i} variant="caption" color={colors.textSecondary}>
                {l}
              </AppText>
            ))}
            <AppText variant="caption" color={colors.textSecondary}>
              {`${intervalText(s.interval)} (${s.custom ? m.intervalCustom : m.intervalGeneric})`}
            </AppText>
          </Pressable>
        );
      })}
      {hiddenItems.length ? (
        <Card testID="maintenance-hidden">
          <AppText variant="subtitle" accessibilityRole="header">
            {m.hiddenTitle}
          </AppText>
          {hiddenItems.map((i) => (
            <Button
              key={i}
              label={m.items[i].name}
              variant="ghost"
              onPress={() => router.push({ pathname: '/manutencao/[item]', params: { item: i } })}
              testID={`maintenance-hidden-${i}`}
            />
          ))}
        </Card>
      ) : null}
      <RemindersCard />
    </Screen>
  );
}

const NOTICE: Record<Exclude<EnableOutcome, 'ENABLED'>, string> = {
  DENIED: m.remindersDenied,
  UNAVAILABLE: m.remindersUnavailable,
};

/** Liga/desliga os avisos. A permissão só é pedida quando a pessoa liga. */
function RemindersCard() {
  const { colors } = useTheme();
  const [on, setOn] = useState(remindersEnabled);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const toggle = async () => {
    setBusy(true);
    setNotice(null);
    if (on) {
      await disableReminders(getGarage(), getMaintenance(), nowMs());
      setOn(false);
    } else {
      const outcome = await enableReminders(getGarage(), getMaintenance(), nowMs());
      if (outcome === 'ENABLED') setOn(true);
      else setNotice(NOTICE[outcome]);
    }
    setBusy(false);
  };

  return (
    <Card testID="maintenance-reminders">
      <AppText variant="subtitle" accessibilityRole="header">
        {m.remindersTitle}
      </AppText>
      <AppText color={colors.textSecondary}>{m.remindersBody}</AppText>
      {on ? <AppText variant="bodyStrong">{m.remindersOn}</AppText> : null}
      {notice ? (
        <AppText accessibilityRole="alert" testID="maintenance-reminders-notice">
          {notice}
        </AppText>
      ) : null}
      <Button
        label={on ? m.remindersTurnOff : m.remindersOff}
        variant={on ? 'ghost' : 'secondary'}
        icon={on ? 'notifications-off-outline' : 'notifications-outline'}
        disabled={busy}
        onPress={() => void toggle()}
        testID="maintenance-reminders-toggle"
      />
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  item: {
    minHeight: touch.minSize,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  itemHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, minWidth: 140 },
}));
