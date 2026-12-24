import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import { AppText, Button, Card, IconBadge, Screen, TextField } from '@/design-system/components';
import { formatDate, formatThousands, nowMs, parseKm } from '@/design-system/format';
import { Appear } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { formatMoney, inPeriod, monthRange, useExpenses } from '@/expenses/expenses';
import { carStatus, useMaintenance } from '@/maintenance/maintenance';
import { refreshRemindersNow } from '@/maintenance/reminders';
import { useDrives } from '@/drives/driveStore';
import { estimateOdometer } from '@/drives/odometerEstimate';
import { setOdometer, useVehicle, vehicleName } from '@/vehicle/vehicle';

import { vehicleDetails } from './vehicleText';
import { BrandMark } from '../vehicleSetup/BrandMark';
import { removeCarAndData } from '../vehicleSetup/carActions';
import { CarSwitcher } from '../vehicleSetup/CarSwitcher';
import { useGoBack } from '../shared/navigation';
import { useOdometerCheck } from '../shared/useOdometerCheck';

export { draftToVehicle } from '../vehicleSetup/VehicleForm';

/**
 * Meu carro: o carro em uso, a troca entre carros, quilometragem e atalhos. Cadastrar, trocar
 * o modelo e editar à mão abrem o cadastro em passos (/veiculo/...).
 */
export function VehicleScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const confirmDestructive = useConfirmDestructive();
  const { colors } = useTheme();
  const styles = useStyles();
  const vehicle = useVehicle();
  const v = copy.vehicle;

  return (
    <Screen title={v.title} onBack={goBack} testID="vehicle-screen">
      {vehicle ? (
        <>
          <Appear index={0}>
            <Card glow testID="vehicle-card">
              <View style={styles.row}>
                <BrandMark name={vehicle.make || vehicle.model} size={64} />
                <View style={styles.flex}>
                  <AppText variant="subtitle" accessibilityRole="header">
                    {vehicleName(vehicle)}
                  </AppText>
                  {vehicle.version ? (
                    <AppText color={colors.textSecondary} testID="vehicle-version-text">
                      {vehicle.version}
                    </AppText>
                  ) : null}
                  {vehicleDetails(vehicle) ? (
                    <AppText color={colors.textSecondary}>{vehicleDetails(vehicle)}</AppText>
                  ) : null}
                  <AppText variant="caption" color={colors.accent} testID="vehicle-origin">
                    {vehicle.catalog ? v.fromCatalog : v.manualEntry}
                  </AppText>
                </View>
              </View>
            </Card>
          </Appear>
          <Appear index={1}>
            <CarSwitcher />
          </Appear>
          <OdometerCard key={vehicle.id} />
          <GarageSummary />
          <AppText variant="caption" color={colors.textSecondary}>
            {v.intro}
          </AppText>
          <Button
            label={v.editCatalog}
            variant="secondary"
            icon="swap-horizontal-outline"
            onPress={() => router.push({ pathname: '/veiculo/editar', params: { id: vehicle.id } })}
            testID="vehicle-edit-catalog"
          />
          <Button
            label={v.editManual}
            variant="secondary"
            icon="create-outline"
            onPress={() =>
              router.push({ pathname: '/veiculo/editar', params: { id: vehicle.id, manual: '1' } })
            }
            testID="vehicle-edit-manual"
          />
          <Button
            label={v.remove}
            variant="ghost"
            onPress={() =>
              confirmDestructive(v.removeTitle, v.removeBody, () => removeCarAndData(vehicle.id))
            }
            testID="vehicle-remove"
          />
        </>
      ) : (
        <Card glow>
          <IconBadge name="car-sport-outline" size={64} />
          <AppText variant="subtitle" accessibilityRole="header">
            {v.emptyTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{v.emptyBody}</AppText>
          <Button
            label={v.add}
            icon="add-circle-outline"
            onPress={() => router.push('/veiculo/novo')}
            testID="vehicle-add"
          />
        </Card>
      )}
    </Screen>
  );
}

/** Quilometragem do painel: base para a manutenção por km e o custo por km. */
function OdometerCard() {
  const { colors, statusPalette } = useTheme();
  const car = useVehicle();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const drives = useDrives(car?.id ?? null);
  const odometer = useOdometerCheck(car?.id ?? null);
  if (!car) return null;
  const estimate = estimateOdometer(car, drives);
  const save = () => {
    const km = parseKm(text);
    if (typeof km !== 'number') {
      odometer.clear();
      setError(copy.garage.badOdometer);
      return;
    }
    setError(null);
    if (!odometer.confirm(km, nowMs())) return;
    Keyboard.dismiss(); // aberto, o teclado cobria a barra de abas
    setOdometer(km, nowMs());
    setText('');
    refreshRemindersNow();
  };
  return (
    <Card testID="garage-odometer">
      <AppText variant="subtitle" accessibilityRole="header">
        {copy.garage.odometerTitle}
      </AppText>
      <AppText color={colors.textSecondary} testID="garage-odometer-value">
        {car.odometerKm !== null && car.odometerAt !== null
          ? copy.garage.odometerAt(formatThousands(car.odometerKm), formatDate(car.odometerAt))
          : copy.garage.odometerNone}
      </AppText>
      {estimate ? (
        <>
          <AppText testID="garage-odometer-estimate">
            {copy.garage.odometerEstimate(
              formatThousands(estimate.drivenKm),
              formatThousands(estimate.km),
            )}
          </AppText>
          <Button
            label={copy.garage.odometerUseEstimate(formatThousands(estimate.km))}
            variant="ghost"
            onPress={() => setText(formatThousands(estimate.km))}
            testID="garage-odometer-use-estimate"
          />
        </>
      ) : null}
      <TextField
        label={copy.garage.odometerNew}
        hint={copy.garage.odometerHint}
        value={text}
        onChangeText={(value) => {
          odometer.clear();
          setText(value);
        }}
        keyboardType="number-pad"
        maxLength={9}
        testID="garage-odometer-input"
      />
      {error ? (
        <AppText accessibilityRole="alert" color={statusPalette.serious.foreground}>
          {error}
        </AppText>
      ) : null}
      {odometer.question ? (
        <AppText accessibilityRole="alert" testID="odometer-question">
          {odometer.question}
        </AppText>
      ) : null}
      <Button
        label={odometer.question ? copy.odometerCheck.saveAnyway : copy.garage.odometerSave}
        variant="secondary"
        disabled={!text.trim()}
        onPress={save}
        testID="garage-odometer-save"
      />
    </Card>
  );
}

/** Resumo de manutenção e gastos do carro ativo, com atalhos para as telas. */
function GarageSummary() {
  const { colors } = useTheme();
  const router = useRouter();
  const car = useVehicle();
  const maintenance = useMaintenance();
  const expenses = useExpenses();
  const [now] = useState(nowMs);
  if (!car) return null;
  const items = carStatus(maintenance.cars[car.id], car.odometerKm, now);
  const count = (s: string) => items.filter((i) => i.status === s).length;
  const { from, to } = monthRange(now);
  const month = inPeriod(expenses, car.id, from, to).reduce((sum, e) => sum + e.amountCents, 0);
  return (
    <>
      <Card testID="garage-maintenance">
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.garage.maintenanceCard}
        </AppText>
        <AppText color={colors.textSecondary} testID="garage-maintenance-summary">
          {copy.garage.maintenanceSummary(count('OVERDUE'), count('SOON'), count('UNKNOWN'))}
        </AppText>
        <Button
          label={copy.garage.openMaintenance}
          variant="secondary"
          icon="construct-outline"
          onPress={() => router.push('/manutencao')}
          testID="garage-open-maintenance"
        />
      </Card>
      <Card testID="garage-expenses">
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.garage.expensesCard}
        </AppText>
        <AppText color={colors.textSecondary} testID="garage-expenses-month">
          {copy.garage.expensesMonth(formatMoney(month))}
        </AppText>
        <Button
          label={copy.garage.openExpenses}
          variant="secondary"
          icon="wallet-outline"
          onPress={() => router.push('/gastos')}
          testID="garage-open-expenses"
        />
      </Card>
    </>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
}));
