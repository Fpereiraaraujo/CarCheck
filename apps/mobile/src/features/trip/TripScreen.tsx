import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, ChoiceChips, Screen } from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useExpenses } from '@/expenses/expenses';
import { DEFAULT_LAYOUT_KEY } from '@/features/live/liveLayout';
import { useGoBack } from '@/features/shared/navigation';
import { useKeepAwake } from '@/native/keepAwake';
import { useObd } from '@/obd/ObdProvider';
import { parseDisplacement, type TripFuel } from '@/trip/fuel';
import {
  resetTrip,
  startTrip,
  stopTrip,
  unmeasuredMs,
  useTrips,
  useTripState,
  type TripRecord,
} from '@/trip/tripRecorder';
import { useVehicle } from '@/vehicle/vehicle';

const t = copy.trip;
/** Falha curta não muda o resultado: só avisa a partir de um minuto. */
const MISSED_SHOWN_MS = 60_000;

function kmPerL(v: number | null): string {
  return v === null ? '—' : v.toFixed(1).replace('.', ',');
}

function Result({ record }: { record: TripRecord }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const rows: [string, string][] = [
    [t.distance, t.km(record.km)],
    [t.fuelUsed, t.liters(record.liters)],
    [t.duration, t.minutes(record.measuredMs / 60_000)],
  ];
  return (
    <View style={styles.list} testID="trip-result">
      {record.measuredMs === 0 ? (
        <AppText testID="trip-no-data">{t.noData}</AppText>
      ) : (
        <>
          <View style={styles.big}>
            <AppText variant="hero" color={colors.telemetry} testID="trip-kmpl">
              {kmPerL(record.kmPerL)}
            </AppText>
            <AppText variant="subtitle" color={colors.textSecondary}>
              {t.kmPerL}
            </AppText>
          </View>
          {record.kmPerL === null ? <AppText>{t.tooShort}</AppText> : null}
          {rows.map(([label, value]) => (
            <View key={label} style={styles.row}>
              <AppText style={styles.flex}>{label}</AppText>
              <AppText variant="bodyStrong">{value}</AppText>
            </View>
          ))}
          {unmeasuredMs(record) >= MISSED_SHOWN_MS ? (
            <AppText color={colors.textSecondary} testID="trip-missed">
              {t.missed(t.minutes(unmeasuredMs(record) / 60_000))}
            </AppText>
          ) : null}
          <AppText variant="caption" color={colors.textSecondary}>
            {record.method === 'MAF' ? t.methodMaf : t.methodMap} {t.estimate}
          </AppText>
        </>
      )}
    </View>
  );
}

/** Medição de consumo (ADR 0016): sem números enquanto mede, resultado ao encerrar. */
export function TripScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const { state, service } = useObd();
  const { colors } = useTheme();
  const styles = useStyles();
  const car = useVehicle();
  const carId = car?.id ?? DEFAULT_LAYOUT_KEY;
  const history = useTrips(carId);
  const trip = useTripState();
  const connected = state.connection.step === 'READY';
  const running = trip.status === 'RUNNING';
  useKeepAwake('carcheck-trip', running);

  const fixedFuel: TripFuel | null =
    car?.fuel === 'GASOLINE' ? 'GASOLINE' : car?.fuel === 'ETHANOL' ? 'ETHANOL' : null;
  const [more, setMore] = useState(false);
  // Flex: começa no que foi posto no último abastecimento; a pessoa pode trocar.
  const lastFuel = useExpenses().find(
    (e) => e.carId === car?.id && (e.fuelType === 'GASOLINE' || e.fuelType === 'ETHANOL'),
  )?.fuelType;
  const [picked, setPicked] = useState<TripFuel | null>(null);
  const chosen = picked ?? (lastFuel === 'ETHANOL' ? 'ETHANOL' : 'GASOLINE');
  const fuel = fixedFuel ?? chosen;
  const diesel = car?.fuel === 'DIESEL';
  const displacementL = car ? parseDisplacement(car.engine) : null;

  const start = () => {
    void startTrip(service, { carId, fuel, displacementL, now: nowMs });
  };

  if (state.purchaseInspection && !running) {
    return (
      <Screen title={t.title} origin={state.origin} onBack={goBack} testID="trip-screen">
        <Card>
          <AppText>{copy.purchase.inspectionAlert}</AppText>
          <Button label={copy.purchase.backToReport} onPress={() => router.push('/comprar')} />
        </Card>
      </Screen>
    );
  }

  // Medindo: só texto e o botão. Nenhum número na tela (ADR 0016).
  if (running) {
    return (
      <Screen
        origin={state.origin}
        footer={<Button label={t.stop} onPress={stopTrip} testID="trip-stop" />}
        testID="trip-screen"
      >
        <View style={styles.measuring} testID="trip-measuring">
          <AppText variant="title" accessibilityRole="header">
            {t.measuring}
          </AppText>
          <AppText color={colors.textSecondary} style={styles.center}>
            {trip.samples === 0 ? t.waiting : t.measuringBody}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={styles.center}>
            {t.setup}
          </AppText>
        </View>
      </Screen>
    );
  }

  return (
    <Screen title={t.title} origin={state.origin} onBack={goBack} testID="trip-screen">
      {trip.status === 'DONE' ? (
        <Card testID="trip-done">
          <AppText variant="subtitle" accessibilityRole="header">
            {t.resultTitle}
          </AppText>
          {t.ends[trip.end] ? (
            <AppText color={colors.textSecondary}>{t.ends[trip.end]}</AppText>
          ) : null}
          <Result record={trip.record} />
          <Button label={t.again} variant="secondary" onPress={resetTrip} testID="trip-again" />
        </Card>
      ) : (
        <Card>
          <AppText>{t.intro}</AppText>

          <AppText variant="caption" color={colors.textSecondary}>
            {t.setup}
          </AppText>
          {!car ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {t.noCar}
            </AppText>
          ) : null}
          {diesel ? (
            <AppText testID="trip-diesel">{t.diesel}</AppText>
          ) : fixedFuel ? null : (
            <ChoiceChips
              label={t.fuelLabel}
              options={(['GASOLINE', 'ETHANOL'] as const).map((f) => ({
                value: f,
                label: t.fuels[f],
              }))}
              value={chosen}
              onChange={(v) => v && setPicked(v)}
              testID="trip-fuel"
            />
          )}
          {displacementL === null ? (
            <AppText variant="caption" color={colors.textSecondary} testID="trip-no-displacement">
              {t.noDisplacement}
            </AppText>
          ) : null}
          {connected ? (
            <Button label={t.start} onPress={start} disabled={diesel} testID="trip-start" />
          ) : (
            <>
              <AppText>{t.notConnected}</AppText>
              <Button label={copy.live.connect} onPress={() => router.push('/conexao')} />
            </>
          )}
          <Button
            label={more ? copy.purchase.collapse : copy.purchase.guide}
            variant="ghost"
            onPress={() => setMore(!more)}
          />
          {more ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {t.estimate}
            </AppText>
          ) : null}
        </Card>
      )}

      {history.length > 0 ? (
        <Card testID="trip-history">
          <AppText variant="subtitle" accessibilityRole="header">
            {t.historyTitle}
          </AppText>
          {history.map((r) => (
            <AppText key={r.at} testID={`trip-history-${r.at}`}>
              {t.historyItem(
                formatDateTime(r.startedAt),
                t.km(r.km),
                `${kmPerL(r.kmPerL)} ${t.kmPerL}`,
              )}
              {r.origin !== 'REAL' ? ` (${t.simulated})` : ''}
            </AppText>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  big: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  measuring: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  center: { textAlign: 'center' },
}));
