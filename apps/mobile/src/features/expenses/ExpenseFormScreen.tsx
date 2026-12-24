import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Keyboard, View, Pressable } from 'react-native';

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
import { formatDate, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { addExpense, getExpenses, updateExpense, EXPENSE_CATEGORIES } from '@/expenses/expenses';
import { refreshRemindersNow } from '@/maintenance/reminders';
import { repairOdometer } from '@/vehicle/odometerDoubt';
import { bumpOdometer, useVehicle, vehicleName } from '@/vehicle/vehicle';

import { newRecordId } from '../maintenance/maintenanceText';
import { CATEGORY_ICONS } from './categoryIcons';
import { useGoBack } from '../shared/navigation';
import { useOdometerCheck } from '../shared/useOdometerCheck';
import { draftFromExpense, validateExpense, type ExpenseDraft } from './expenseForm';

const e = copy.expenses;

export function ExpenseFormScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  const car = useVehicle();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Com `id`, corrige um registro deste carro em vez de criar outro.
  const [editing] = useState(
    () => (id && getExpenses().find((x) => x.id === id && x.carId === car?.id)) || null,
  );
  const [draft, setDraft] = useState<ExpenseDraft>(() =>
    editing
      ? draftFromExpense(editing)
      : {
          category: null,
          amount: '',
          date: formatDate(nowMs()),
          km: '',
          liters: '',
          fullTank: null,
          note: '',
        },
  );
  const [error, setError] = useState<string | null>(null);
  const odometer = useOdometerCheck(car?.id ?? null, editing);
  const update = (patch: Partial<ExpenseDraft>) => setDraft((d) => ({ ...d, ...patch }));

  if (!car)
    return (
      <Screen title={editing ? e.editTitle : e.formTitle} onBack={goBack} testID="expense-form">
        <Card>
          <AppText>{e.needCar}</AppText>
        </Card>
      </Screen>
    );

  const save = () => {
    const now = nowMs();
    const out = validateExpense(draft, now);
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
      // O tipo de combustível só aparece no formulário de abastecimento: não pode se perder aqui.
      const fuelType = out.expense.category === 'FUEL' ? editing.fuelType : undefined;
      updateExpense({
        ...out.expense,
        at,
        id: editing.id,
        carId: car.id,
        ...(fuelType ? { fuelType } : {}),
      });
      repairOdometer(car.id, editing);
    } else addExpense({ ...out.expense, id: newRecordId(now), carId: car.id });
    bumpOdometer(car.id, out.expense.km, at);
    refreshRemindersNow();
    goBack();
  };

  return (
    <Screen
      title={editing ? e.editTitle : e.formTitle}
      onBack={goBack}
      testID="expense-form"
      footer={
        <View style={styles.footer}>
          {error ? (
            <AppText
              accessibilityRole="alert"
              color={statusPalette.serious.foreground}
              testID="expense-error"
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
            label={odometer.question ? copy.odometerCheck.saveAnyway : e.save}
            onPress={save}
            testID="expense-save"
          />
        </View>
      }
    >
      <MoneyField
        boxed
        label={`${e.amountShort} · ${vehicleName(car)}`}
        value={draft.amount}
        onChange={(amount) => update({ amount })}
        maxLength={14}
        testID="expense-amount"
      />
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={e.category}>
        {EXPENSE_CATEGORIES.map((c) => {
          const selected = draft.category === c;
          return (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={e.categories[c]}
              onPress={() => update({ category: selected ? null : c })}
              testID={`expense-category-${c}`}
              style={[styles.tile, selected && styles.tileOn]}
            >
              <Ionicons
                name={CATEGORY_ICONS[c]}
                size={24}
                color={selected ? colors.accent : colors.textSecondary}
                importantForAccessibility="no"
              />
              <AppText
                variant="caption"
                color={selected ? colors.text : colors.textSecondary}
                style={styles.tileText}
                // Palavra única encolhe em vez de partir ("Combustív/el").
                numberOfLines={e.categoriesShort[c].includes(' ') ? 2 : 1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {e.categoriesShort[c]}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <Card>
        <TextField
          label={e.date}
          hint={copy.maintenance.recordDateHint}
          value={draft.date}
          onChangeText={(date) => update({ date })}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          testID="expense-date"
        />
        <TextField
          label={e.km}
          hint={e.kmHint}
          value={draft.km}
          onChangeText={(km) => {
            odometer.clear();
            update({ km });
          }}
          keyboardType="number-pad"
          maxLength={9}
          testID="expense-km"
        />
        {draft.category === 'FUEL' ? (
          <>
            <TextField
              label={e.liters}
              hint={e.litersHint}
              value={draft.liters}
              onChangeText={(liters) => update({ liters })}
              keyboardType="decimal-pad"
              maxLength={7}
              testID="expense-liters"
            />
            <ChoiceChips
              label={e.fullTank}
              options={[
                { value: 'YES', label: e.fullTankYes },
                { value: 'NO', label: e.fullTankNo },
              ]}
              value={draft.fullTank === null ? null : draft.fullTank ? 'YES' : 'NO'}
              onChange={(v) => update({ fullTank: v === null ? null : v === 'YES' })}
              testID="expense-full"
            />
            <AppText variant="caption" color={colors.textSecondary}>
              {e.fullTankHint}
            </AppText>
          </>
        ) : null}
        <TextField
          label={e.note}
          value={draft.note}
          onChangeText={(note) => update({ note })}
          maxLength={200}
          testID="expense-note"
        />
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  footer: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: '22%',
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.surface,
  },
  tileOn: { borderColor: colors.primary },
  tileText: { alignSelf: 'stretch', textAlign: 'center', fontSize: 12, lineHeight: 16 },
}));
