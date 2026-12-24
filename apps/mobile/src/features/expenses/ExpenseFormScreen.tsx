import Ionicons from '@expo/vector-icons/Ionicons';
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
import { addExpense, EXPENSE_CATEGORIES } from '@/expenses/expenses';
import { refreshRemindersNow } from '@/maintenance/reminders';
import { bumpOdometer, useVehicle, vehicleName } from '@/vehicle/vehicle';

import { newRecordId } from '../maintenance/maintenanceText';
import { CATEGORY_ICONS } from './categoryIcons';
import { useGoBack } from '../shared/navigation';
import { useOdometerCheck } from '../shared/useOdometerCheck';
import { validateExpense, type ExpenseDraft } from './expenseForm';

const e = copy.expenses;

export function ExpenseFormScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  const car = useVehicle();
  const [draft, setDraft] = useState<ExpenseDraft>(() => ({
    category: null,
    amount: '',
    date: formatDate(nowMs()),
    km: '',
    liters: '',
    fullTank: null,
    note: '',
  }));
  const [error, setError] = useState<string | null>(null);
  const odometer = useOdometerCheck(car?.id ?? null);
  const update = (patch: Partial<ExpenseDraft>) => setDraft((d) => ({ ...d, ...patch }));

  if (!car)
    return (
      <Screen title={e.formTitle} onBack={goBack} testID="expense-form">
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
    if (!odometer.confirm(out.expense.km, out.expense.at)) return;
    Keyboard.dismiss();
    addExpense({ ...out.expense, id: newRecordId(now), carId: car.id });
    bumpOdometer(car.id, out.expense.km, out.expense.at);
    refreshRemindersNow();
    goBack();
  };

  return (
    <Screen
      title={e.formTitle}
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
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.surface,
  },
  tileOn: { borderColor: colors.primary },
  tileText: { textAlign: 'center' },
}));
