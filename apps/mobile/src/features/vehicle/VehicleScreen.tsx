import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  IconBadge,
  Screen,
  TextField,
} from '@/design-system/components';
import { formatDate, formatThousands, nowMs, parseKm } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import {
  formatMoney,
  forgetCarExpenses,
  inPeriod,
  monthRange,
  useExpenses,
} from '@/expenses/expenses';
import { forgetCarLayout } from '@/features/live/liveLayout';
import { forgetCarAlertRules } from '@/obd/alertRules';
import { forgetCarTrips } from '@/trip/tripRecorder';
import { carStatus, forgetCar, useMaintenance } from '@/maintenance/maintenance';
import { forgetCarRecordings } from '@/obd/liveRecording';
import { refreshRemindersNow } from '@/maintenance/reminders';
import {
  addCar,
  FUELS,
  MAX_CARS,
  MIN_YEAR,
  removeVehicle,
  saveVehicle,
  setActiveCar,
  setOdometer,
  TRANSMISSIONS,
  useGarage,
  useVehicle,
  validYear,
  vehicleName,
  type Fuel,
  type Transmission,
  type Vehicle,
} from '@/vehicle/vehicle';

import { vehicleDetails } from './vehicleText';
import { useGoBack } from '../shared/navigation';

interface Draft {
  make: string;
  model: string;
  year: string;
  engine: string;
  transmission: Transmission | null;
  fuel: Fuel | null;
}

const toDraft = (v: Vehicle | null): Draft => ({
  make: v?.make ?? '',
  model: v?.model ?? '',
  year: v?.year ? String(v.year) : '',
  engine: v?.engine ?? '',
  transmission: v?.transmission ?? null,
  fuel: v?.fuel ?? null,
});

/** Valida o rascunho. Ano vazio é permitido; ano preenchido precisa ser plausível. */
export function draftToVehicle(
  d: Draft,
  nowYear = new Date().getFullYear(),
): { vehicle: Vehicle } | { error: string } {
  const make = d.make.trim();
  const model = d.model.trim();
  if (!make && !model) return { error: copy.vehicle.needName };
  const year = d.year.trim() ? validYear(d.year, nowYear) : null;
  if (d.year.trim() && year === null) return { error: copy.vehicle.badYear(MIN_YEAR, nowYear + 1) };
  return {
    vehicle: {
      make,
      model,
      year,
      engine: d.engine.trim(),
      transmission: d.transmission,
      fuel: d.fuel,
    },
  };
}

/** Remove o carro ativo e tudo o que é dele (manutenção, gastos, avisos). */
function removeActiveCar() {
  const id = removeVehicle();
  if (id) {
    forgetCar(id);
    forgetCarExpenses(id);
    forgetCarLayout(id);
    forgetCarAlertRules(id);
    forgetCarTrips(id);
    forgetCarRecordings(id);
  }
  refreshRemindersNow();
}

export function VehicleScreen() {
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const { colors } = useTheme();
  const styles = useStyles();
  const vehicle = useVehicle();
  const garage = useGarage();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startEdit = () => {
    setError(null);
    setAdding(false);
    setDraft(toDraft(vehicle));
  };
  const startAdd = () => {
    setError(null);
    setAdding(true);
    setDraft(toDraft(null));
  };

  if (draft) {
    // Atualização funcional: digitação rápida não perde letra por usar um rascunho antigo.
    const update = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
    const save = () => {
      const out = draftToVehicle(draft);
      if ('error' in out) {
        setError(out.error);
        return;
      }
      if (adding && vehicle) {
        if (addCar(out.vehicle) === null) {
          setError(copy.garage.full(MAX_CARS));
          return;
        }
      } else {
        saveVehicle(out.vehicle);
      }
      refreshRemindersNow(); // o nome do carro vai no texto do aviso
      setDraft(null);
    };
    return (
      <Screen
        title={adding && vehicle ? copy.garage.addTitle : copy.vehicle.title}
        onBack={goBack}
        testID="vehicle-form"
      >
        <AppText color={colors.textSecondary}>{copy.vehicle.intro}</AppText>
        <Card glow>
          <TextField
            label={copy.vehicle.make}
            hint={copy.vehicle.makeHint}
            value={draft.make}
            onChangeText={(make) => update({ make })}
            autoCapitalize="words"
            maxLength={40}
            testID="vehicle-make"
          />
          <TextField
            label={copy.vehicle.model}
            hint={copy.vehicle.modelHint}
            value={draft.model}
            onChangeText={(model) => update({ model })}
            autoCapitalize="words"
            maxLength={40}
            testID="vehicle-model"
          />
          <TextField
            label={copy.vehicle.year}
            hint={copy.vehicle.yearHint}
            value={draft.year}
            onChangeText={(year) => update({ year: year.replace(/\D/g, '') })}
            keyboardType="number-pad"
            maxLength={4}
            testID="vehicle-year"
          />
          <TextField
            label={copy.vehicle.engine}
            hint={copy.vehicle.engineHint}
            value={draft.engine}
            onChangeText={(engine) => update({ engine })}
            maxLength={20}
            testID="vehicle-engine"
          />
          <ChoiceChips
            label={copy.vehicle.transmission}
            options={TRANSMISSIONS.map((t) => ({ value: t, label: copy.vehicle.transmissions[t] }))}
            value={draft.transmission}
            onChange={(transmission) => update({ transmission })}
            testID="vehicle-transmission"
          />
          <ChoiceChips
            label={copy.vehicle.fuel}
            options={FUELS.map((f) => ({ value: f, label: copy.vehicle.fuels[f] }))}
            value={draft.fuel}
            onChange={(fuel) => update({ fuel })}
            testID="vehicle-fuel"
          />
          {error ? (
            <AppText accessibilityRole="alert" color={colors.accent} testID="vehicle-error">
              {error}
            </AppText>
          ) : null}
        </Card>
        {/* Botões no fim do formulário (não fixos): fixos com a barra de abas cobriam os campos. */}
        <View style={styles.footer}>
          <Button label={copy.vehicle.save} onPress={save} testID="vehicle-save" />
          <Button label={copy.vehicle.cancel} variant="ghost" onPress={() => setDraft(null)} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen title={copy.vehicle.title} onBack={goBack} testID="vehicle-screen">
      {vehicle ? (
        <>
          {garage.cars.length > 1 ? (
            <ChoiceChips
              label={copy.garage.choose}
              options={garage.cars.map((c) => ({ value: c.id, label: vehicleName(c) }))}
              value={vehicle.id}
              onChange={(id) => id && setActiveCar(id)}
              testID="garage-car"
            />
          ) : null}
          <Card glow testID="vehicle-card">
            <View style={styles.row}>
              <IconBadge name="car-sport" size={64} />
              <View style={styles.flex}>
                <AppText variant="subtitle" accessibilityRole="header">
                  {vehicleName(vehicle)}
                </AppText>
                {vehicleDetails(vehicle) ? (
                  <AppText color={colors.textSecondary}>{vehicleDetails(vehicle)}</AppText>
                ) : null}
              </View>
            </View>
          </Card>
          <OdometerCard key={vehicle.id} />
          <GarageSummary />
          <AppText variant="caption" color={colors.textSecondary}>
            {copy.vehicle.intro}
          </AppText>
          <Button
            label={copy.vehicle.edit}
            variant="secondary"
            icon="create-outline"
            onPress={startEdit}
          />
          {garage.cars.length < MAX_CARS ? (
            <Button
              label={copy.garage.addAnother}
              variant="secondary"
              icon="add-circle-outline"
              onPress={startAdd}
              testID="garage-add"
            />
          ) : null}
          <Button
            label={copy.vehicle.remove}
            variant="ghost"
            onPress={() =>
              confirmDestructive(copy.vehicle.removeTitle, copy.vehicle.removeBody, removeActiveCar)
            }
            testID="vehicle-remove"
          />
        </>
      ) : (
        <Card glow>
          <IconBadge name="car-sport-outline" size={64} />
          <AppText variant="subtitle" accessibilityRole="header">
            {copy.vehicle.emptyTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{copy.vehicle.emptyBody}</AppText>
          <Button
            label={copy.vehicle.add}
            icon="add-circle-outline"
            onPress={startEdit}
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
  if (!car) return null;
  const save = () => {
    const km = parseKm(text);
    if (typeof km !== 'number') {
      setError(copy.garage.badOdometer);
      return;
    }
    setError(null);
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
      <TextField
        label={copy.garage.odometerNew}
        hint={copy.garage.odometerHint}
        value={text}
        onChangeText={setText}
        keyboardType="number-pad"
        maxLength={9}
        testID="garage-odometer-input"
      />
      {error ? (
        <AppText accessibilityRole="alert" color={statusPalette.serious.foreground}>
          {error}
        </AppText>
      ) : null}
      <Button
        label={copy.garage.odometerSave}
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
  footer: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
}));
