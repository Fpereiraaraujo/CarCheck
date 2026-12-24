import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import { AppText, Button, Card, ChoiceChips, MoreInfo, Screen } from '@/design-system/components';
import { formatDate, formatThousands, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import {
  averageConsumption,
  EXPENSE_CATEGORIES,
  formatMoney,
  inPeriod,
  MIN_COST_SPAN_KM,
  monthRange,
  removeExpense,
  summarize,
  useExpenses,
  yearRange,
} from '@/expenses/expenses';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { formatDecimal, formatLiters } from './expenseForm';
import { expenseCsv } from './expenseCsv';
import { shareConversation } from '../scannerTest/shareConversation';

const e = copy.expenses;
type Period = 'MONTH' | 'YEAR';

/** Resumo e lançamentos de gastos do carro ativo. */
export function ExpensesScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const car = useVehicle();
  const all = useExpenses();
  const [period, setPeriod] = useState<Period>('MONTH');
  const [now] = useState(nowMs);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);

  if (!car)
    return (
      <Screen title={e.title} onBack={goBack} testID="expenses-screen">
        <Card>
          <AppText testID="expenses-need-car">{e.needCar}</AppText>
          <Button label={copy.home.tiles.vehicle} onPress={() => router.navigate('/meu-carro')} />
        </Card>
      </Screen>
    );

  const { from, to } = period === 'MONTH' ? monthRange(now) : yearRange(now);
  const list = inPeriod(all, car.id, from, to);
  const summary = summarize(list);
  // Consumo usa todos os abastecimentos do carro: um mês costuma ter poucos tanques cheios.
  const kml = averageConsumption(all.filter((x) => x.carId === car.id));

  return (
    <Screen
      title={e.title}
      onBack={goBack}
      testID="expenses-screen"
      footer={
        <Button
          label={e.add}
          icon="add-circle-outline"
          onPress={() => router.push('/gastos/novo')}
          testID="expenses-add"
        />
      }
    >
      <AppText variant="bodyStrong">{vehicleName(car)}</AppText>
      <MoreInfo text={e.intro} />
      <ChoiceChips<Period>
        label={e.period}
        options={[
          { value: 'MONTH', label: e.month },
          { value: 'YEAR', label: e.year },
        ]}
        value={period}
        onChange={(p) => p && setPeriod(p)}
        testID="expenses-period"
      />
      <Card glow testID="expenses-summary">
        <AppText variant="caption" color={colors.textSecondary}>
          {e.total}
        </AppText>
        <AppText variant="metric" testID="expenses-total">
          {formatMoney(summary.totalCents)}
        </AppText>
        {EXPENSE_CATEGORIES.filter((c) => summary.byCategory[c]).map((c) => (
          <View key={c} style={styles.line}>
            <AppText style={styles.flex}>{e.categories[c]}</AppText>
            <AppText variant="bodyStrong">{formatMoney(summary.byCategory[c] ?? 0)}</AppText>
          </View>
        ))}
        <View style={styles.line}>
          <AppText style={styles.flex}>{e.costPerKm}</AppText>
          <AppText variant="bodyStrong" testID="expenses-cost-per-km">
            {summary.costPerKmCents !== null ? formatMoney(summary.costPerKmCents) : '—'}
          </AppText>
        </View>
        {summary.costPerKmCents === null ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {e.costPerKmNone(formatThousands(MIN_COST_SPAN_KM))}
          </AppText>
        ) : null}
        <View style={styles.line}>
          <AppText style={styles.flex}>{e.consumption}</AppText>
          <AppText variant="bodyStrong" testID="expenses-consumption">
            {kml !== null ? e.consumptionValue(formatDecimal(kml)) : '—'}
          </AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          {kml !== null ? e.consumptionHint : e.consumptionNone}
        </AppText>
      </Card>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {e.listTitle}
        </AppText>
        {list.length > 0 ? (
          <>
            <Button
              variant="secondary"
              label={exporting ? copy.benchmark.exportBusy : copy.benchmark.expenseExport}
              icon="download-outline"
              disabled={exporting}
              onPress={() => {
                setExporting(true);
                setExportFailed(false);
                void shareConversation(
                  expenseCsv(list),
                  `raiox-motor-gastos-${from}.csv`,
                  copy.benchmark.expenseFileTitle,
                  'text/csv',
                )
                  .then((outcome) => setExportFailed(outcome === 'FAILED'))
                  .catch(() => setExportFailed(true))
                  .finally(() => setExporting(false));
              }}
              testID="expenses-export-csv"
            />
            <AppText variant="caption" color={colors.textSecondary}>
              {copy.benchmark.expenseExportNote}
            </AppText>
            {exportFailed ? <AppText>{copy.benchmark.exportFailed}</AppText> : null}
          </>
        ) : null}
        {list.length === 0 ? (
          <AppText color={colors.textSecondary} testID="expenses-empty">
            {e.empty}
          </AppText>
        ) : (
          list.map((x) => (
            <View key={x.id} style={styles.item} testID="expense-item">
              <View style={styles.line}>
                <AppText variant="bodyStrong" style={styles.flex}>
                  {e.item(e.categories[x.category], formatDate(x.at))}
                </AppText>
                <AppText variant="bodyStrong">{formatMoney(x.amountCents)}</AppText>
              </View>
              {x.km !== null || x.liters !== null || x.note ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {e.itemDetail(
                    x.km !== null ? e.kmValue(formatThousands(x.km)) : '',
                    x.liters !== null ? e.litersValue(formatLiters(x.liters)) : '',
                    x.fullTank ? e.fullTankTag : '',
                    x.note,
                  )}
                </AppText>
              ) : null}
              <Button
                label={e.remove}
                variant="ghost"
                onPress={() =>
                  confirmDestructive(e.removeTitle, e.removeBody, () => removeExpense(x.id))
                }
              />
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  item: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
}));
