import type { DataOrigin } from '@carcheck/obd-core';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import {
  evaluateBattery,
  saveBatteryTest,
  useBatteryTests,
  type BatteryEvaluation,
  type BatteryMeasure,
} from '@/battery/batteryTest';
import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  MoreInfo,
  Screen,
  SectionTitle,
  StatusBadge,
} from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useObd } from '@/obd/ObdProvider';
import { getGarage, useVehicle } from '@/vehicle/vehicle';

import { BatteryTrendCard } from './BatteryTrendCard';

import { useGoBack } from '../shared/navigation';

/** Amostras em repouso e duração da medição da partida. */
export const RESTING_SAMPLES = 5;
export const RESTING_GAP_MS = 300;
export const CRANK_WINDOW_MS = 10_000;

type Phase =
  | { step: 'INTRO' }
  | { step: 'RESTING' }
  | { step: 'READY'; resting: number[] }
  | { step: 'CRANKING'; resting: number[] }
  /** `lost`: o scanner caiu no meio da partida (tensão baixa costuma reiniciar o aparelho). */
  | { step: 'DONE'; evaluation: BatteryEvaluation; lost: boolean }
  /** A tensão é de motor ligado: não pede a partida, que forçaria o motor de arranque. */
  | { step: 'ENGINE_ON' }
  | { step: 'UNAVAILABLE' };

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function MeasureRow({ label, measure }: { label: string; measure: BatteryMeasure }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const b = copy.battery;
  const value = measure.volts === null ? b.notMeasured : b.volts(measure.volts);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${label}: ${value}. ${b.verdicts[measure.verdict]}`}
      testID={`battery-${measure.verdict}`}
    >
      <View style={styles.rowHead}>
        <AppText variant="bodyStrong" style={styles.flex}>
          {label}
        </AppText>
        <StatusBadge tone={measure.tone} label={value} />
      </View>
      <AppText color={colors.textSecondary}>{b.verdicts[measure.verdict]}</AppText>
    </View>
  );
}

/**
 * Teste de bateria e partida: tensão em repouso, a menor tensão durante a partida e a carga com o
 * motor ligado, tudo pelo ATRV (já na allowlist). Valor ausente nunca vira zero.
 */
export function BatteryScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const { state, service } = useObd();
  const vehicle = useVehicle();
  // Só os testes do carro em uso.
  const history = useBatteryTests().filter((r) => r.carId === (vehicle?.id ?? null));
  const [phase, setPhase] = useState<Phase>({ step: 'INTRO' });
  const alive = useRef(true);
  const origin = useRef<DataOrigin | null>(null);
  const testCar = useRef<string | null>(null);
  const validTest = useRef(true);
  const b = copy.battery;
  const ready = state.connection.step === 'READY';

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      service.cancel();
    };
  }, [service]);

  if (state.purchaseInspection) {
    return (
      <Screen title={b.title} origin={state.origin} onBack={goBack} testID="battery-screen">
        <Card>
          <AppText>{copy.purchase.inspectionAlert}</AppText>
          <Button label={copy.purchase.backToReport} onPress={() => router.push('/comprar')} />
        </Card>
      </Screen>
    );
  }

  /** Lê uma vez. 'STOP' = o teste não pode seguir (sem tensão, desconectou). */
  const readOnce = async (): Promise<number | 'STOP' | null> => {
    const r = await service.readVoltage().catch(() => null);
    if (!r) return null;
    if (r.status === 'OK') {
      if (
        getGarage().activeId !== testCar.current ||
        (origin.current !== null && origin.current !== r.origin)
      ) {
        validTest.current = false;
        return 'STOP';
      }
      origin.current = r.origin;
      return r.volts;
    }
    return 'STOP';
  };

  const measureResting = async () => {
    testCar.current = getGarage().activeId;
    origin.current = null;
    validTest.current = true;
    setPhase({ step: 'RESTING' });
    const samples: number[] = [];
    for (let i = 0; i < RESTING_SAMPLES && alive.current; i++) {
      const v = await readOnce();
      if (v === 'STOP') {
        if (alive.current) setPhase({ step: 'UNAVAILABLE' });
        return;
      }
      if (v !== null) samples.push(v);
      await wait(RESTING_GAP_MS);
    }
    if (!alive.current) return;
    if (!samples.length) setPhase({ step: 'UNAVAILABLE' });
    else if (evaluateBattery(samples, []).resting.verdict === 'RESTING_ENGINE_ON')
      setPhase({ step: 'ENGINE_ON' });
    else setPhase({ step: 'READY', resting: samples });
  };

  const measureCrank = async (resting: number[]) => {
    if (!validTest.current || getGarage().activeId !== testCar.current) {
      setPhase({ step: 'UNAVAILABLE' });
      return;
    }
    setPhase({ step: 'CRANKING', resting });
    const samples: number[] = [];
    let lost = false;
    const end = nowMs() + CRANK_WINDOW_MS;
    while (alive.current && nowMs() < end) {
      const v = await readOnce();
      if (v === 'STOP') {
        lost = service.getState().connection.step !== 'READY';
        break;
      }
      if (v !== null) samples.push(v);
      else await wait(100);
    }
    if (!alive.current) return;
    if (!validTest.current || getGarage().activeId !== testCar.current || origin.current === null) {
      setPhase({ step: 'UNAVAILABLE' });
      return;
    }
    const evaluation = evaluateBattery(resting, samples);
    saveBatteryTest({
      ...evaluation,
      at: nowMs(),
      origin: origin.current,
      carId: testCar.current,
    });
    setPhase({ step: 'DONE', evaluation, lost });
  };

  const footer = (() => {
    if (!ready) return null;
    if (phase.step === 'INTRO')
      return (
        <Button
          label={b.measureResting}
          onPress={() => void measureResting()}
          testID="battery-resting"
        />
      );
    if (phase.step === 'READY')
      return (
        <Button
          label={b.startCrank}
          onPress={() => void measureCrank(phase.resting)}
          testID="battery-crank"
        />
      );
    if (phase.step === 'DONE' || phase.step === 'UNAVAILABLE' || phase.step === 'ENGINE_ON')
      return <Button label={b.again} onPress={() => setPhase({ step: 'INTRO' })} />;
    return null;
  })();

  return (
    <Screen
      title={b.title}
      origin={state.origin}
      onBack={goBack}
      testID="battery-screen"
      footer={footer}
    >
      {ready ? (
        <MoreInfo text={b.intro} />
      ) : (
        <EmptyState icon="battery-half-outline" title={b.needConnection} body={b.intro}>
          <Button label={b.connect} icon="bluetooth" onPress={() => router.push('/conexao')} />
        </EmptyState>
      )}

      {(ready && phase.step === 'INTRO') || phase.step === 'RESTING' ? (
        <Card>
          <SectionTitle icon="battery-half-outline">{b.step1Title}</SectionTitle>
          <AppText>{b.step1Body}</AppText>
          {phase.step === 'RESTING' ? (
            <View style={styles.busy}>
              <ActivityIndicator color={colors.accent} />
              <AppText>{b.measuring}</AppText>
            </View>
          ) : null}
        </Card>
      ) : null}

      {phase.step === 'READY' || phase.step === 'CRANKING' ? (
        <Card testID="battery-step2">
          <SectionTitle icon="key-outline">{b.step2Title}</SectionTitle>
          <AppText>{b.step2Body}</AppText>
          {phase.step === 'CRANKING' ? (
            <View style={styles.busy}>
              <ActivityIndicator color={colors.accent} />
              <View style={styles.flex}>
                <AppText variant="subtitle">{b.crankNow}</AppText>
                <AppText color={colors.textSecondary}>{b.crankHint}</AppText>
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      {phase.step === 'UNAVAILABLE' ? (
        <Card testID="battery-unavailable">
          <AppText>{b.unavailable}</AppText>
        </Card>
      ) : null}

      {phase.step === 'ENGINE_ON' ? (
        <Card testID="battery-engine-on">
          <AppText accessibilityRole="alert">{b.verdicts.RESTING_ENGINE_ON}</AppText>
        </Card>
      ) : null}

      {phase.step === 'DONE' ? (
        <Card testID="battery-result">
          <SectionTitle icon="pulse-outline">{b.resultTitle}</SectionTitle>
          {phase.lost ? (
            <AppText accessibilityRole="alert" testID="battery-lost">
              {b.lostInCrank}
            </AppText>
          ) : null}
          <MeasureRow label={b.rows.resting} measure={phase.evaluation.resting} />
          <MeasureRow label={b.rows.crank} measure={phase.evaluation.crank} />
          <MeasureRow label={b.rows.charging} measure={phase.evaluation.charging} />
          <AppText variant="caption" color={colors.textSecondary}>
            {b.note}
          </AppText>
          <Button
            label={copy.xray.seeInXray}
            icon="cube-outline"
            variant="secondary"
            onPress={() => router.push({ pathname: '/raio-x', params: { peca: 'battery' } })}
            testID="battery-xray"
          />
        </Card>
      ) : null}

      {history.length > 0 ? (
        <BatteryTrendCard records={history} carId={vehicle?.id ?? null} />
      ) : null}

      {history.length > 0 && phase.step !== 'DONE' ? (
        <Card>
          <SectionTitle icon="time-outline">{b.lastTitle}</SectionTitle>
          {history.slice(0, 5).map((r) => (
            <View key={r.at} style={styles.historyRow}>
              <AppText style={styles.flex}>
                {r.origin === 'REAL'
                  ? formatDateTime(r.at)
                  : copy.safety.simulated(formatDateTime(r.at))}
              </AppText>
              <AppText color={colors.textSecondary}>
                {[r.resting.volts, r.crank.volts, r.charging.volts]
                  .map((v) => (v === null ? '—' : b.volts(v)))
                  .join(' · ')}
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flex: { flex: 1 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  row: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  historyRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs },
}));
