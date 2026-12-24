import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  MetricTile,
  MoreInfo,
  Screen,
  TextField,
} from '@/design-system/components';
import { formatDate, formatThousands } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { formatMoney, removeExpense, useExpenses } from '@/expenses/expenses';
import {
  consumptionDrop,
  fuelAdvice,
  fuelUps,
  parsePricePerLiter,
  summarizeFuel,
} from '@/fuelups/fuelups';
import { useTrips } from '@/trip/tripRecorder';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

import { formatDecimal, formatLiters } from '../expenses/expenseForm';
import { useGoBack } from '../shared/navigation';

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

  if (!car)
    return (
      <Screen title={f.title} onBack={goBack} testID="fuelups-screen">
        <Card>
          <AppText>{f.needCar}</AppText>
        </Card>
      </Screen>
    );

  const fills = fuelUps(all, car.id);
  const summary = summarizeFuel(fills);
  const drop = consumptionDrop(summary.intervals);
  const intervalByEnd = new Map(summary.intervals.map((i) => [i.endId, i]));
  // Estimativa das medições pelo scanner (Medir consumo / Diário), para comparar.
  const measured = trips.filter((t) => t.kmPerL !== null && t.origin === 'REAL');
  const estKm = measured.reduce((s, t) => s + t.km, 0);
  const estL = measured.reduce((s, t) => s + t.liters, 0);
  const estimate = estKm > 1 && estL > 0 ? estKm / estL : null;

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
      <AppText variant="bodyStrong">{vehicleName(car)}</AppText>
      <MoreInfo text={f.intro} />

      <Card testID="fuelups-summary">
        <AppText variant="subtitle" accessibilityRole="header">
          {f.summaryTitle}
        </AppText>
        {summary.kmPerL === null ? (
          <AppText color={colors.textSecondary} testID="fuelups-not-enough">
            {f.notEnough}
          </AppText>
        ) : (
          <View style={styles.grid}>
            <MetricTile
              icon="speedometer-outline"
              label={f.kmPerL}
              value={formatDecimal(summary.kmPerL)}
              testID="fuelups-kmpl"
            />
            <MetricTile
              icon="cash-outline"
              label={f.costPerKm}
              value={summary.costPerKmCents === null ? '—' : money(summary.costPerKmCents)}
              testID="fuelups-cost-km"
            />
          </View>
        )}
        {summary.kmPerL !== null && summary.costPerKmCents === null ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {f.costShort}
          </AppText>
        ) : null}
        {(['GASOLINE', 'ETHANOL', 'DIESEL'] as const).map((k) => {
          const v = summary.byFuel[k];
          return v ? (
            <AppText key={k} variant="caption" color={colors.textSecondary}>
              {f.byFuel(f.fuels[k], formatDecimal(v.kmPerL))}
            </AppText>
          ) : null;
        })}
        {summary.avgPricePerLiterCents !== null ? (
          <View style={styles.line}>
            <AppText style={styles.flex}>{f.avgPrice}</AppText>
            <AppText variant="bodyStrong">{money(summary.avgPricePerLiterCents)}</AppText>
          </View>
        ) : null}
        {summary.count > 0 ? (
          <View style={styles.line}>
            <AppText style={styles.flex}>{f.totalFilled}</AppText>
            <AppText variant="bodyStrong">{formatMoney(summary.totalCents)}</AppText>
          </View>
        ) : null}
        {estimate !== null ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {f.estimateCompare(formatDecimal(estimate))}
          </AppText>
        ) : null}
      </Card>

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

      <FuelAdviceCard byFuel={summary.byFuel} />

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {f.listTitle}
        </AppText>
        {fills.length === 0 ? (
          <AppText color={colors.textSecondary} testID="fuelups-empty">
            {f.empty}
          </AppText>
        ) : (
          fills.map((x) => {
            const interval = intervalByEnd.get(x.id);
            return (
              <View key={x.id} style={styles.item} testID="fuelup-item">
                <View style={styles.line}>
                  <AppText variant="bodyStrong" style={styles.flex}>
                    {formatDate(x.at)}
                  </AppText>
                  <AppText variant="bodyStrong">
                    {f.item(
                      x.liters !== null ? formatLiters(x.liters) : '—',
                      formatMoney(x.amountCents),
                    )}
                  </AppText>
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  {[
                    x.km !== null ? f.itemKm(formatThousands(x.km)) : null,
                    x.fuelType ? f.fuels[x.fuelType] : null,
                    x.fullTank ? f.full : f.partial,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>
                {interval ? (
                  <AppText variant="caption" color={colors.telemetry} testID="fuelup-interval">
                    {f.interval(formatDecimal(interval.kmPerL), money(interval.costPerKmCents))}
                  </AppText>
                ) : null}
                <Button
                  label={f.remove}
                  variant="ghost"
                  onPress={() =>
                    confirmDestructive(f.removeTitle, f.removeBody, () => removeExpense(x.id))
                  }
                />
              </View>
            );
          })
        )}
        <AppText variant="caption" color={colors.textSecondary}>
          {f.alsoInExpenses}
        </AppText>
      </Card>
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

const useStyles = makeStyles(({ colors }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 130 },
  advice: { gap: spacing.xs },
  item: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
}));
