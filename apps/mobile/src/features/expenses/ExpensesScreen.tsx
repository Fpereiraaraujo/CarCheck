import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  EmptyState,
  ListRow,
  Meter,
  RowList,
  Screen,
  SegmentedTabs,
  StatRow,
} from '@/design-system/components';
import { formatDate, formatThousands, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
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
import { RemoveButton } from '../shared/RemoveButton';
import { CATEGORY_ICONS } from './categoryIcons';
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
        <EmptyState icon="wallet-outline" title={e.needCar} testID="expenses-need-car">
          <Button label={copy.home.tiles.vehicle} onPress={() => router.navigate('/meu-carro')} />
        </EmptyState>
      </Screen>
    );

  const { from, to } = period === 'MONTH' ? monthRange(now) : yearRange(now);
  const list = inPeriod(all, car.id, from, to);
  const summary = summarize(list);
  const categories = EXPENSE_CATEGORIES.filter((c) => summary.byCategory[c]).sort(
    (a, b) => (summary.byCategory[b] ?? 0) - (summary.byCategory[a] ?? 0),
  );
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
      <SegmentedTabs<Period>
        label={e.period}
        options={[
          { value: 'MONTH', label: e.month },
          { value: 'YEAR', label: e.year },
        ]}
        value={period}
        onChange={setPeriod}
        testID="expenses-period"
      />
      <View style={styles.head} testID="expenses-summary">
        <AppText style={styles.total} testID="expenses-total">
          {formatMoney(summary.totalCents)}
        </AppText>
        <AppText color={colors.textSecondary}>{vehicleName(car)}</AppText>
      </View>
      <StatRow
        items={[
          {
            label: e.costPerKm,
            value: summary.costPerKmCents !== null ? formatMoney(summary.costPerKmCents) : '—',
            testID: 'expenses-cost-per-km',
          },
          {
            label: e.consumption,
            value: kml !== null ? e.consumptionValue(formatDecimal(kml)) : '—',
            testID: 'expenses-consumption',
          },
        ]}
      />
      {summary.costPerKmCents === null || kml === null ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {[
            summary.costPerKmCents === null
              ? `${e.costPerKm}: ${e.costPerKmNone(formatThousands(MIN_COST_SPAN_KM))}.`
              : '',
            kml === null ? `${e.consumption}: ${e.consumptionNone}.` : '',
          ]
            .filter(Boolean)
            .join('\n')}
        </AppText>
      ) : null}
      {categories.length > 0 ? (
        <RowList>
          {categories.map((c) => (
            <ListRow
              key={c}
              icon={CATEGORY_ICONS[c]}
              title={e.categories[c]}
              value={formatMoney(summary.byCategory[c] ?? 0)}
              strongValue
              below={
                <Meter
                  fraction={(summary.byCategory[c] ?? 0) / summary.totalCents}
                  color={colors.primary}
                />
              }
            />
          ))}
        </RowList>
      ) : null}

      {list.length === 0 ? (
        <EmptyState icon="wallet-outline" title={e.empty} body={e.intro} testID="expenses-empty" />
      ) : (
        <>
          <AppText variant="section" accessibilityRole="header">
            {e.listTitle}
          </AppText>
          <RowList>
            {list.map((x) => (
              <ListRow
                key={x.id}
                icon={CATEGORY_ICONS[x.category]}
                title={e.categories[x.category]}
                subtitle={e.itemDetail(
                  formatDate(x.at),
                  x.km !== null ? e.kmValue(formatThousands(x.km)) : '',
                  x.liters !== null ? e.litersValue(formatLiters(x.liters)) : '',
                  x.fullTank ? e.fullTankTag : '',
                  x.note,
                )}
                value={formatMoney(x.amountCents)}
                strongValue
                trailing={null}
                onPress={() => router.push({ pathname: '/gastos/novo', params: { id: x.id } })}
                action={
                  <RemoveButton
                    label={e.remove}
                    onPress={() =>
                      confirmDestructive(e.removeTitle, e.removeBody, () => removeExpense(x.id))
                    }
                  />
                }
                testID="expense-item"
              />
            ))}
          </RowList>
          <Button
            variant="ghost"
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
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  head: { gap: 2 },
  total: { fontSize: 40, lineHeight: 48, fontWeight: '600', fontVariant: ['tabular-nums'] },
}));
