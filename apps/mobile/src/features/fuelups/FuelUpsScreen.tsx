import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ListRow,
  RowList,
  Screen,
  StatRow,
  TextField,
} from '@/design-system/components';
import { formatDate, formatThousands, keepTogether } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useDrives } from '@/drives/driveStore';
import { formatMoney, removeExpense, useExpenses } from '@/expenses/expenses';
import {
  consumptionDrop,
  fuelAdvice,
  fuelUps,
  parsePricePerLiter,
  scannerEstimate,
  summarizeFuel,
} from '@/fuelups/fuelups';
import { useTrips } from '@/trip/tripRecorder';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

import { formatDecimal, formatLiters } from '../expenses/expenseForm';
import { useGoBack } from '../shared/navigation';
import { RemoveButton } from '../shared/RemoveButton';

const f = copy.fuelups;

/** R$ com centavos fracionados ("R$ 0,42"). */
const money = (cents: number) => formatMoney(Math.round(cents));
const pct = (r: number) => String(Math.round(r * 100));

/** Abastecimentos do carro em uso: consumo real, custo por km e "etanol ou gasolina?". */
export function FuelUpsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const car = useVehicle();
  const all = useExpenses();
  const trips = useTrips(car?.id ?? '');
  const drives = useDrives(car?.id ?? null);

  if (!car)
    return (
      <Screen title={f.title} onBack={goBack} testID="fuelups-screen">
        <EmptyState icon="water-outline" title={f.needCar} />
      </Screen>
    );

  const fills = fuelUps(all, car.id);
  const summary = summarizeFuel(fills);
  const drop = consumptionDrop(summary.intervals);
  const intervalByEnd = new Map(summary.intervals.map((i) => [i.endId, i]));
  // Estimativa das medições pelo scanner (Medir consumo / Diário), para comparar.
  const estimate = scannerEstimate([...trips, ...drives]);

  const byFuel = (['GASOLINE', 'ETHANOL', 'DIESEL'] as const).flatMap((k) => {
    const v = summary.byFuel[k];
    return v ? [f.byFuel(f.fuels[k], formatDecimal(v.kmPerL))] : [];
  });
  const costShort = summary.kmPerL !== null && summary.costPerKmCents === null;
  const stats = [
    ...(summary.kmPerL !== null
      ? [
          {
            label: f.costPerKm,
            value: summary.costPerKmCents === null ? '—' : money(summary.costPerKmCents),
            testID: 'fuelups-cost-km',
          },
        ]
      : []),
    ...(summary.avgPricePerLiterCents !== null
      ? [{ label: f.avgPrice, value: money(summary.avgPricePerLiterCents) }]
      : []),
    ...(summary.count > 0
      ? [{ label: f.totalFilled, value: formatMoney(summary.totalCents) }]
      : []),
  ];

  return (
    <Screen
      title={f.title}
      onBack={goBack}
      testID="fuelups-screen"
      footer={
        <Button
          label={f.add}
          icon="add"
          onPress={() => router.push('/abastecimentos/novo')}
          testID="fuelups-add"
        />
      }
    >
      <View style={styles.head} testID="fuelups-summary">
        {summary.kmPerL === null ? (
          <>
            <AppText variant="display">{f.summaryTitle}</AppText>
            <AppText color={colors.textSecondary} testID="fuelups-not-enough">
              {f.notEnough}
            </AppText>
          </>
        ) : (
          <>
            <View style={styles.big} accessible testID="fuelups-kmpl">
              <AppText style={styles.number}>{formatDecimal(summary.kmPerL)}</AppText>
              <AppText variant="subtitle" color={colors.textSecondary}>
                km/l
              </AppText>
            </View>
            <AppText color={colors.textSecondary}>
              {`${f.summaryTitle} · ${vehicleName(car)}`}
            </AppText>
          </>
        )}
      </View>
      {stats.length ? <StatRow items={stats} /> : null}
      {byFuel.length > 1 || estimate !== null || costShort ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {[
            ...(byFuel.length > 1 ? byFuel : []),
            estimate !== null ? f.estimateCompare(formatDecimal(estimate)) : '',
            costShort ? f.costShort : '',
          ]
            .filter(Boolean)
            .join('\n')}
        </AppText>
      ) : null}

      {drop ? (
        <Card testID="fuelups-drop">
          <AppText variant="subtitle" accessibilityRole="header">
            {f.dropTitle}
          </AppText>
          <AppText>
            {f.dropBody(formatDecimal(drop.last), formatDecimal(drop.usual), pct(drop.ratio))}
          </AppText>
          <AppText color={colors.textSecondary}>{f.dropTips}</AppText>
        </Card>
      ) : null}

      {fills.length === 0 ? (
        <EmptyState icon="water-outline" title={f.empty} body={f.intro} testID="fuelups-empty" />
      ) : (
        <>
          <AppText variant="section" accessibilityRole="header">
            {f.listTitle}
          </AppText>
          <RowList>
            {fills.map((x) => {
              const interval = intervalByEnd.get(x.id);
              return (
                <ListRow
                  key={x.id}
                  icon="water-outline"
                  title={formatDate(x.at)}
                  subtitle={[
                    x.liters !== null ? `${formatLiters(x.liters)} L` : null,
                    x.km !== null ? f.itemKm(formatThousands(x.km)) : null,
                    x.fuelType ? f.fuels[x.fuelType] : null,
                    x.fullTank ? f.full : f.partial,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  below={
                    interval ? (
                      <AppText variant="caption" color={colors.telemetry} testID="fuelup-interval">
                        {keepTogether(
                          f.interval(
                            formatDecimal(interval.kmPerL),
                            money(interval.costPerKmCents),
                          ),
                        )}
                      </AppText>
                    ) : null
                  }
                  value={formatMoney(x.amountCents)}
                  strongValue
                  trailing={null}
                  onPress={() =>
                    router.push({ pathname: '/abastecimentos/novo', params: { id: x.id } })
                  }
                  action={
                    <RemoveButton
                      label={f.remove}
                      onPress={() =>
                        confirmDestructive(f.removeTitle, f.removeBody, () => removeExpense(x.id))
                      }
                    />
                  }
                  testID="fuelup-item"
                />
              );
            })}
          </RowList>
          <AppText variant="caption" color={colors.textSecondary}>
            {f.alsoInExpenses}
          </AppText>
        </>
      )}

      <FuelAdviceCard byFuel={summary.byFuel} />
    </Screen>
  );
}

function FuelAdviceCard({ byFuel }: { byFuel: ReturnType<typeof summarizeFuel>['byFuel'] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [eth, setEth] = useState('');
  const [gas, setGas] = useState('');
  const e = parsePricePerLiter(eth);
  const g = parsePricePerLiter(gas);
  const advice = e !== null && g !== null ? fuelAdvice(e, g, byFuel) : null;
  return (
    <Card testID="fuel-advice">
      <AppText variant="subtitle" accessibilityRole="header">
        {f.adviceTitle}
      </AppText>
      <AppText color={colors.textSecondary}>{f.adviceIntro}</AppText>
      <View style={styles.grid}>
        <View style={styles.flex}>
          <TextField
            label={f.ethanolPrice}
            value={eth}
            onChangeText={setEth}
            keyboardType="decimal-pad"
            maxLength={6}
            testID="advice-ethanol"
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label={f.gasolinePrice}
            value={gas}
            onChangeText={setGas}
            keyboardType="decimal-pad"
            maxLength={6}
            testID="advice-gasoline"
          />
        </View>
      </View>
      {advice ? (
        <View style={styles.advice} testID="advice-result">
          <AppText variant="bodyStrong">
            {advice.better === 'ETHANOL'
              ? f.adviceEthanol
              : advice.better === 'GASOLINE'
                ? f.adviceGasoline
                : f.adviceTie}
          </AppText>
          <AppText>{f.adviceRatio(pct(advice.priceRatio), pct(advice.breakEven))}</AppText>
          {advice.costPerKm ? (
            <AppText>
              {f.adviceCost(money(advice.costPerKm.ETHANOL), money(advice.costPerKm.GASOLINE))}
            </AppText>
          ) : null}
          <AppText variant="caption" color={colors.textSecondary}>
            {advice.basis === 'REAL' ? f.adviceReal : f.adviceRule}
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, minWidth: 130 },
  advice: { gap: spacing.xs },
  head: { gap: 2 },
  big: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  number: { fontSize: 48, lineHeight: 56, fontWeight: '600', fontVariant: ['tabular-nums'] },
}));
