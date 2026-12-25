import type { DiagnosticResult, Reading } from '@carcheck/obd-core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useBatteryTests } from '@/battery/batteryTest';
import { copy } from '@/copy/pt-BR';
import { isCleanCheck } from '@/obd/cleanCheck';
import {
  AppText,
  Button,
  Card,
  Gauge,
  MoreInfo,
  NavRow,
  ReadingRow,
  Screen,
  SegmentedTabs,
  StatusPill,
  TimeChart,
  EmptyState,
} from '@/design-system/components';
import { gaugeFraction } from '@/design-system/components/Gauge';
import { formatNumber, formatShortWhen, nowMs, unitLabel } from '@/design-system/format';
import { readingParts } from '@/design-system/readingParts';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useLiveWhileFocused } from '@/obd/useLiveWhileFocused';
import { useVehicle } from '@/vehicle/vehicle';

import { batteryCard, coolingCard, systemCards, SystemRows } from '../result/DiagnosticOverview';
import { useGoBack } from '../shared/navigation';
import { FindingRows } from '../xray/FindingRows';
import { cardsWithFindings, findingsForCard } from '../xray/findings';
import { useFindings } from '../xray/useFindings';
import {
  ANALYSIS_TABS,
  checkReading,
  checksTrend,
  isAnalysisTab,
  liveReading,
  trendStats,
  type AnalysisTab,
} from './analysis';

const a = copy.analysis;

/** Faixas só do desenho do medidor; o julgamento vem das referências do Diagnóstico. */
const PARTS = {
  engine: {
    metric: 'COOLANT_TEMP',
    title: copy.result.overview.cooling,
    min: 40,
    max: 130,
    unit: 'celsius',
    others: ['ENGINE_RPM', 'ENGINE_LOAD', 'THROTTLE_POS', 'INTAKE_AIR_TEMP'],
    xray: 'radiator',
  },
  battery: {
    metric: 'CONTROL_MODULE_VOLTAGE',
    title: copy.result.overview.battery,
    min: 10,
    max: 16,
    unit: 'volt',
    others: ['CONTROL_MODULE_VOLTAGE', 'ENGINE_RPM'],
    xray: 'battery',
  },
} as const;

/** Medidor, gráfico das verificações e atalhos de uma parte do carro. */
function PartAnalysis({
  kind,
  results,
}: {
  kind: 'engine' | 'battery';
  results: readonly DiagnosticResult[];
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { state } = useObd();
  const tests = useBatteryTests();
  const vehicle = useVehicle();
  const part = PARTS[kind];
  const last = results[0] ?? null;

  const snapshot = state.live.status === 'RUNNING' ? state.live.snapshot : null;
  const now = liveReading(snapshot, part.metric);
  const reading = now ?? checkReading(last, part.metric);
  const findings = useFindings(last, last?.origin ?? state.origin);
  const plain = kind === 'engine' ? coolingCard(reading) : batteryCard(reading);
  // O medidor é da tensão ou temperatura lida; os outros achados do sistema vêm logo abaixo.
  const card = cardsWithFindings([plain], findings)[0] ?? plain;
  const shown = readingParts(reading, unitLabel(part.unit));
  const value =
    reading?.status === 'OK'
      ? reading.value
      : reading?.status === 'STALE'
        ? reading.lastValue
        : null;
  const when = now ? a.now : last && value !== null ? a.checkedAt(formatShortWhen(last.finishedAt, nowMs())) : a.never; // prettier-ignore

  const trend = checksTrend(results, part.metric);
  const stats = trendStats(trend);
  const readings: Partial<Record<string, Reading<number>>> = snapshot?.readings ?? last?.readings ?? {}; // prettier-ignore
  const others = part.others.flatMap((id) => {
    const r = readings[id];
    return r && r.status !== 'UNSUPPORTED' ? [{ id, reading: r }] : [];
  });
  const lastTest = kind === 'battery' ? tests.find((t) => t.carId === (vehicle?.id ?? null)) : null;

  return (
    <>
      <Card style={styles.hero} testID={`analysis-${kind}`}>
        <Gauge
          fraction={value === null ? null : gaugeFraction(value, part.min, part.max)}
          size={208}
          stroke={14}
          color={statusPalette[card.tone === 'neutral' ? 'info' : card.tone].foreground}
          dimmed={shown.stale}
          accessibilityLabel={`${part.title}: ${shown.value} ${shown.unit}`}
        >
          <AppText variant="hero" color={shown.available ? colors.text : colors.textSecondary}>
            {shown.value}
          </AppText>
          <AppText color={colors.textSecondary}>{shown.unit}</AppText>
        </Gauge>
        <View style={styles.chip}>
          <StatusPill tone={card.tone} label={card.chip} testID="analysis-chip" />
        </View>
        <AppText
          variant="caption"
          color={now ? colors.telemetry : colors.textSecondary}
          testID="analysis-when"
        >
          {now ? `● ${when}` : when}
        </AppText>
        {value !== null ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {a.reference}
          </AppText>
        ) : null}
      </Card>

      <FindingRows findings={findingsForCard(card.key, findings)} />

      {last ? (
        <Card testID="analysis-trend">
          <AppText variant="subtitle" accessibilityRole="header">
            {a.trendTitle}
          </AppText>
          {stats ? (
            <>
              <View accessible accessibilityLabel={a.trendLabel(trend.length)}>
                <TimeChart
                  series={[{ points: trend, color: colors.accent }]}
                  from={0}
                  to={Math.max(1, trend.length - 1)}
                  height={110}
                />
              </View>
              <View style={styles.stats}>
                {(
                  [
                    [copy.sensor.min, stats.min],
                    [copy.sensor.average, stats.average],
                    [copy.sensor.max, stats.max],
                  ] as const
                ).map(([label, v]) => (
                  <View key={label} style={styles.stat} accessible>
                    <AppText variant="label" color={colors.textSecondary}>
                      {label}
                    </AppText>
                    <AppText variant="subtitle">
                      {`${formatNumber(v, part.unit)} ${unitLabel(part.unit)}`}
                    </AppText>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <AppText color={colors.textSecondary}>{a.trendOne}</AppText>
          )}
        </Card>
      ) : null}

      {others.length ? (
        <Card testID="analysis-more">
          <AppText variant="subtitle" accessibilityRole="header">
            {a.more}
          </AppText>
          {others.map(({ id, reading: r }) => (
            <ReadingRow
              key={id}
              label={copy.result.readings[id] ?? copy.live.tiles[id]}
              reading={r}
            />
          ))}
        </Card>
      ) : null}

      <MoreInfo label={copy.sensor.meaningTitle} text={copy.sensor.meaning[part.metric]} />

      {kind === 'battery' ? (
        <NavRow
          icon="battery-half-outline"
          title={a.batteryTest}
          subtitle={
            lastTest ? a.lastBatteryTest(formatShortWhen(lastTest.at, nowMs())) : a.batteryTestHint
          }
          onPress={() => router.push('/bateria')}
          testID="analysis-battery-test"
        />
      ) : null}
      <NavRow
        icon="pulse-outline"
        title={a.live}
        subtitle={a.liveHint}
        onPress={() => router.push({ pathname: '/sensor/[id]', params: { id: part.metric } })}
        testID="analysis-live"
      />
      <NavRow
        icon="cube-outline"
        title={a.xray}
        subtitle={a.xrayHint}
        onPress={() => router.push({ pathname: '/raio-x', params: { peca: part.xray } })}
        testID="analysis-xray"
      />
    </>
  );
}

/** Códigos da última verificação. "Nenhum" só quando ela terminou completa. */
function FaultsAnalysis({ result }: { result: DiagnosticResult }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const n = result.dtcs.length;
  const clean = isCleanCheck(result);
  return (
    <>
      <Card style={styles.hero} testID="analysis-faults">
        <AppText
          variant="hero"
          color={
            n ? statusPalette.attention.foreground : clean ? colors.text : colors.textSecondary
          }
        >
          {n ? String(n) : clean ? '0' : '—'}
        </AppText>
        <AppText variant="subtitle" style={styles.center}>
          {n ? a.faultsTitle(n) : clean ? a.noFaults : a.faultsUnknown}
        </AppText>
        {clean ? (
          <AppText variant="caption" color={colors.textSecondary} style={styles.center}>
            {a.noFaultsNote}
          </AppText>
        ) : null}
        <AppText variant="caption" color={colors.textSecondary}>
          {a.checkedAt(formatShortWhen(result.finishedAt, nowMs()))}
        </AppText>
      </Card>
      {result.dtcs.map((d, i) => (
        <NavRow
          key={`${d.code}-${i}`}
          icon="warning-outline"
          tint={statusPalette.attention.foreground}
          title={d.code}
          subtitle={copy.fault.explain(d.code)?.title ?? a.unknownCode}
          onPress={() => router.push({ pathname: '/falha/[codigo]', params: { codigo: d.code } })}
          testID={`analysis-code-${d.code}`}
        />
      ))}
      <NavRow
        icon="document-text-outline"
        title={a.fullResult}
        subtitle={a.fullResultHint}
        onPress={() => router.navigate('/resultado')}
        testID="analysis-full"
      />
      {n ? (
        <NavRow
          icon="cube-outline"
          title={a.xray}
          subtitle={a.xrayHint}
          onPress={() => router.push({ pathname: '/raio-x', params: { modo: 'diagnostic' } })}
          testID="analysis-xray"
        />
      ) : null}
    </>
  );
}

/**
 * Análise do carro: abre ao tocar em Motor, Bateria ou Falhas no Início. Mostra a última
 * verificação e o caminho até ela; com o scanner conectado, Motor e Bateria ficam ao vivo.
 */
export function AnalysisScreen() {
  const { foco } = useLocalSearchParams<{ foco?: string }>();
  const goBack = useGoBack();
  const router = useRouter();
  const { state, service } = useObd();
  const { entries } = useHistory();
  const vehicle = useVehicle();
  const checkCars = useCheckCars();
  const [tab, setTab] = useState<AnalysisTab>(isAnalysisTab(foco) ? foco : 'all');
  // O carro no scanner durante a pré-compra não é o da Garagem: nada dele aparece aqui.
  const canRead = state.connection.step === 'READY' && !state.purchaseInspection;
  useLiveWhileFocused(service, canRead && (tab === 'engine' || tab === 'battery'));

  const results = entriesForCar(entries, vehicle?.id ?? null, checkCars).map((e) => e.result);
  const last = results[0] ?? null;
  const findings = useFindings(last, last?.origin ?? state.origin);
  const measuring = canRead && (tab === 'engine' || tab === 'battery');
  const origin = measuring ? state.origin : (last?.origin ?? state.origin);

  return (
    <Screen title={a.title} origin={origin} onBack={goBack} testID="analysis-screen">
      <SegmentedTabs
        label={a.tabsLabel}
        options={ANALYSIS_TABS.map((t) => ({ value: t, label: a.tabs[t] }))}
        value={tab}
        onChange={setTab}
        testID="analysis-tabs"
      />
      {tab === 'engine' || tab === 'battery' ? (
        <PartAnalysis key={tab} kind={tab} results={results} />
      ) : last && tab === 'faults' ? (
        <FaultsAnalysis result={last} />
      ) : last ? (
        <>
          <AppText variant="section" accessibilityRole="header">
            {a.systems}
          </AppText>
          <SystemRows cards={cardsWithFindings(systemCards(last), findings)} />
          <AppText variant="caption">
            {a.checkedAt(formatShortWhen(last.finishedAt, nowMs()))}
          </AppText>
          <Card testID="analysis-readings">
            <AppText variant="subtitle" accessibilityRole="header">
              {a.more}
            </AppText>
            {Object.entries(last.readings).flatMap(([id, r]) =>
              r.status === 'OK' || r.status === 'STALE'
                ? [
                    <ReadingRow
                      key={id}
                      label={copy.result.readings[id as keyof typeof copy.result.readings] ?? id}
                      reading={r as Reading<number>}
                    />,
                  ]
                : [],
            )}
          </Card>
          <NavRow
            icon="document-text-outline"
            title={a.fullResult}
            subtitle={a.fullResultHint}
            onPress={() => router.navigate('/resultado')}
            testID="analysis-full"
          />
        </>
      ) : (
        <EmptyState
          icon="analytics-outline"
          title={a.emptyTitle}
          body={a.emptyBody}
          testID="analysis-empty"
        />
      )}
      {last ? null : (
        <Button
          label={copy.home.checkCar}
          icon="scan"
          onPress={() => router.push(canRead ? '/resultado' : '/conexao')}
          testID="analysis-check"
        />
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  chip: { alignSelf: 'center' },
  hero: { alignItems: 'center', gap: spacing.sm },
  center: { textAlign: 'center' },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, alignItems: 'center' },
}));
