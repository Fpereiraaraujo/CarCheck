import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  MoneyField,
  Screen,
  TextField,
} from '@/design-system/components';
import { formatDate, formatThousands, nowMs } from '@/design-system/format';
import { spacing } from '@/design-system/tokens';
import { useTheme } from '@/design-system/theme';
import {
  addExpense,
  getExpenses,
  updateExpense,
  FUEL_KINDS,
  type FuelKind,
} from '@/expenses/expenses';
import { draftFromFuelUp, validateFuelUp, type FuelUpDraft } from '@/fuelups/fuelupForm';
import { refreshRemindersNow } from '@/maintenance/reminders';
import { repairOdometer } from '@/vehicle/odometerDoubt';
import { bumpOdometer, useVehicle, vehicleName, type Fuel } from '@/vehicle/vehicle';

import { newRecordId } from '../maintenance/maintenanceText';
import { useGoBack } from '../shared/navigation';
import { useOdometerCheck } from '../shared/useOdometerCheck';

const f = copy.fuelups;

/** Combustível sugerido pelo cadastro (flex fica sem sugestão). */
export function defaultFuelKind(fuel: Fuel | null | undefined): FuelKind | null {
  return fuel === 'GASOLINE' || fuel === 'ETHANOL' || fuel === 'DIESEL' ? fuel : null;
}

export function FuelUpFormScreen() {
  const { statusPalette, colors } = useTheme();
  const goBack = useGoBack();
  const router = useRouter();
  const car = useVehicle();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Com `id`, corrige um registro deste carro em vez de criar outro.
  const [editing] = useState(
    () => (id && getExpenses().find((x) => x.id === id && x.carId === car?.id)) || null,
  );
  const [draft, setDraft] = useState<FuelUpDraft>(() =>
    editing
      ? draftFromFuelUp(editing)
      : {
          date: formatDate(nowMs()),
          // Vazio de propósito: o km antigo já preenchido passava sem conferir e estragava o consumo.
          km: '',
          liters: '',
          price: '',
          total: '',
          fullTank: true,
          fuel: defaultFuelKind(car?.fuel),
        },
  );
  const [error, setError] = useState<string | null>(null);
  const odometer = useOdometerCheck(car?.id ?? null, editing);
  const update = (patch: Partial<FuelUpDraft>) => setDraft((d) => ({ ...d, ...patch }));

  if (!car)
    return (
      <Screen title={editing ? f.editTitle : f.formTitle} onBack={goBack} testID="fuelup-form">
        <Card>
          <AppText>{f.needCar}</AppText>
          <Button label={copy.vehicle.add} onPress={() => router.push('/veiculo/novo')} />
        </Card>
      </Screen>
    );

  const save = () => {
    const now = nowMs();
    const out = validateFuelUp(draft, now);
    if ('error' in out) {
      odometer.clear();
      setError(out.error);
      return;
    }
    setError(null);
    // Mesmo dia: mantém a hora do registro.
    const sameDay = editing !== null && formatDate(editing.at) === formatDate(out.expense.at);
    const at = sameDay ? editing.at : out.expense.at;
    if (!odometer.confirm(out.expense.km, at)) return;
    Keyboard.dismiss();
    if (editing) {
      updateExpense({ ...out.expense, at, note: editing.note, id: editing.id, carId: car.id });
      repairOdometer(car.id, editing);
    } else addExpense({ ...out.expense, id: newRecordId(now), carId: car.id });
    bumpOdometer(car.id, out.expense.km, at);
    refreshRemindersNow();
    goBack();
  };

  return (
    <Screen
      title={editing ? f.editTitle : f.formTitle}
      onBack={goBack}
      testID="fuelup-form"
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? (
            <AppText
              accessibilityRole="alert"
              color={statusPalette.serious.foreground}
              testID="fuelup-error"
            >
              {error}
            </AppText>
          ) : null}
          {odometer.question ? (
            <AppText accessibilityRole="alert" testID="odometer-question">
              {odometer.question}
            </AppText>
          ) : null}
          <Button
            label={odometer.question ? copy.odometerCheck.saveAnyway : f.save}
            onPress={save}
            testID="fuelup-save"
          />
        </View>
      }
    >
      <MoneyField
        boxed
        label={`${f.total} · ${vehicleName(car)}`}
        value={draft.total}
        onChange={(total) => update({ total })}
        maxLength={12}
        testID="fuelup-total"
      />
      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <TextField
              label={f.liters}
              value={draft.liters}
              onChangeText={(liters) => update({ liters })}
              keyboardType="decimal-pad"
              maxLength={7}
              testID="fuelup-liters"
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextField
              label={f.price}
              value={draft.price}
              onChangeText={(price) => update({ price })}
              keyboardType="decimal-pad"
              maxLength={6}
              testID="fuelup-price"
            />
          </View>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          {f.twoOfThree}
        </AppText>
        <TextField
          label={f.km}
          hint={car.odometerKm !== null ? f.kmLast(formatThousands(car.odometerKm)) : f.kmHint}
          value={draft.km}
          onChangeText={(km) => {
            odometer.clear();
            update({ km });
          }}
          keyboardType="number-pad"
          maxLength={9}
          testID="fuelup-km"
        />
        <ChoiceChips
          label={f.fullTank}
          options={[
            { value: 'YES', label: f.fullTankYes },
            { value: 'NO', label: f.fullTankNo },
          ]}
          value={draft.fullTank ? 'YES' : 'NO'}
          onChange={(v) => update({ fullTank: v !== 'NO' })}
          testID="fuelup-full"
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {f.fullTankHint}
        </AppText>
        <ChoiceChips
          label={f.fuel}
          options={FUEL_KINDS.map((k) => ({ value: k, label: f.fuels[k] }))}
          value={draft.fuel}
          onChange={(fuel) => update({ fuel })}
          testID="fuelup-fuel"
        />
        <TextField
          label={f.date}
          hint={copy.maintenance.recordDateHint}
          value={draft.date}
          onChangeText={(date) => update({ date })}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          testID="fuelup-date"
        />
      </Card>
    </Screen>
  );
}
