import type { DiagnosticResult } from '@carcheck/obd-core';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Share, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { FreezeFrameValues } from '@/features/shared/FreezeFrameValues';
import { RepairEntry } from '@/features/repair/RepairEntry';
import { getLights, useLights } from '@/dashboard/dashboardLights';
import { clearBefore, returnedCodes, useClears } from '@/dtcClear/clearLog';
import {
  AppText,
  Button,
  Card,
  MoreInfo,
  NavRow,
  ReadingRow,
  RoundIconButton,
  Screen,
  SectionTitle,
  SegmentedTabs,
  StatusBadge,
  EmptyState,
} from '@/design-system/components';
import { formatDate, formatDateTime } from '@/design-system/format';
import { Appear } from '@/design-system/motion';
import { radius, spacing, type StatusTone } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { compareWithPrevious, type Comparison } from '@/history/compare';
import { entriesForCar, useCheckCars } from '@/history/checkCars';
import { frameOf, useFreezes } from '@/history/freezeLog';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useGarage, type Car } from '@/vehicle/vehicle';

import { clearableCodes } from '../clearCodes/ClearCodesScreen';
import { DashboardAlerts, DashboardLightsCard, lightsTone } from '../dashboard/DashboardLights';
import { ActiveCarChip } from '../vehicleSetup/ActiveCarChip';
import { HeaderIcons } from '../shared/HeaderIcons';
import { attachResult, canAttach, usePurchaseDraft } from '../purchase/purchaseDraft';
import { assessmentBadges, assessmentSummary, nextStepsFor } from './assessmentView';
import { ReadinessCard } from './ReadinessCard';
import { readinessView } from './readinessView';
import { buildShareText } from './shareText';
import { AskAiCard, OverviewHero, systemCards } from './DiagnosticOverview';
import { DriveAdviceCard, FaultCard, WorkshopCard } from './ResultCards';
import { FindingRows } from '../xray/FindingRows';
import { cardsWithFindings, type Finding } from '../xray/findings';
import { useFindings } from '../xray/useFindings';
import { SystemTiles } from './SystemTiles';
import { summaryMetrics, systemRows, type SummaryMetric } from './summaryMetrics';

const READING_ORDER = [
  'COOLANT_TEMP',
  'ENGINE_RPM',
  'VEHICLE_SPEED',
  'ENGINE_LOAD',
  'THROTTLE_POS',
  'CONTROL_MODULE_VOLTAGE',
  'DISTANCE_SINCE_CLEAR',
  'TIME_SINCE_CLEAR',
  'DISTANCE_WITH_MIL',
] as const;

function carLabel(car: Car): string {
  return [car.make, car.model, car.year ? String(car.year) : ''].filter(Boolean).join(' ');
}

/**
 * Temperatura do motor nas últimas verificações deste carro até esta (mais antiga primeiro).
 * Só leituras válidas; menos de 2 pontos não desenha nada.
 */
export function coolantTrend(
  entries: readonly { result: DiagnosticResult }[],
  result: DiagnosticResult,
  max = 12,
): number[] {
  const upTo = entries.some((e) => e.result.id === result.id)
    ? entries.filter((e) => e.result.finishedAt <= result.finishedAt)
    : [{ result }, ...entries.filter((e) => e.result.finishedAt < result.finishedAt)];
  return upTo
    .slice(0, max)
    .map((e) => e.result.readings.COOLANT_TEMP)
    .flatMap((r) => (r?.status === 'OK' ? [r.value] : []))
    .reverse();
}

function Bullets({ items }: { items: readonly string[] }) {
  const styles = useStyles();
  return (
    <View style={styles.bullets}>
      {items.map((item) => (
        <View key={item} style={styles.bullet}>
          <AppText importantForAccessibility="no">•</AppText>
          <AppText style={styles.flex}>{item}</AppText>
        </View>
      ))}
    </View>
  );
}

export function ResultScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { state, service } = useObd();
  const { entries: allEntries } = useHistory();
  const garage = useGarage();
  const checkCars = useCheckCars();
  // Só as verificações do carro em uso (e as antigas, de antes da marcação por carro).
  const entries = entriesForCar(allEntries, garage.activeId, checkCars);
  const purchase = usePurchaseDraft();
  const sessionCar = state.lastResult?.context
    ? state.lastResult.context.vehicleId
    : state.lastResult
      ? checkCars[state.lastResult.id]
      : undefined;
  // Aba Diagnóstico: a verificação desta sessão (se for deste carro) ou a última salva dele.
  const result =
    (state.lastResult &&
    (state.lastResult.context?.purchaseRequestAt != null
      ? canAttach(purchase, state.lastResult) || purchase?.resultId === state.lastResult.id
      : sessionCar === undefined || sessionCar === garage.activeId)
      ? state.lastResult
      : null) ??
    entries[0]?.result ??
    null;
  const resultCarId = result?.context
    ? result.context.vehicleId
    : result
      ? (checkCars[result.id] ?? garage.activeId)
      : garage.activeId;
  const resultCar = garage.cars.find((c) => c.id === resultCarId) ?? null;
  const findings = useFindings(
    result,
    result?.origin ?? state.origin,
    result?.context?.purchaseRequestAt == null && resultCarId === garage.activeId,
  );

  if (!result) {
    return (
      <Screen
        title={copy.result.screenTitle}
        origin={state.origin}
        inTabs
        headerLeft={<HeaderIcons testID="result-header-ai" />}
      >
        <ActiveCarChip car={resultCar} />
        <EmptyState icon="scan-outline" title={copy.result.emptyTitle} body={copy.result.emptyBody}>
          <Button label={copy.home.checkCar} onPress={() => router.replace('/conexao')} />
        </EmptyState>
      </Screen>
    );
  }

  const checkAgain = () => {
    if (state.purchaseInspection || result.context?.purchaseRequestAt != null) {
      router.replace('/comprar');
      return;
    }
    if (state.connection.step === 'READY') {
      service.runDiagnostic();
      router.replace('/diagnostico');
    } else {
      router.replace('/conexao');
    }
  };

  return (
    <Screen
      title={copy.result.screenTitle}
      origin={result.origin}
      inTabs
      testID="result-screen"
      headerLeft={<HeaderIcons testID="result-header-ai" />}
      headerRight={
        <RoundIconButton
          icon="share-outline"
          label={copy.result.overview.share}
          onPress={() =>
            void Share.share({ message: buildShareText(result, getLights(result.id)) })
          }
          testID="result-share"
        />
      }
      footer={
        <View style={styles.footer}>
          {purchase && canAttach(purchase, result) ? (
            <Button
              label={copy.purchase.backToReport}
              icon="document-text-outline"
              onPress={() => {
                attachResult(purchase, result.id, result);
                // O roteiro já está na pilha: volta até ele em vez de abrir outro por cima.
                router.dismissTo('/comprar');
              }}
              testID="result-back-to-purchase"
            />
          ) : null}
          {!canAttach(purchase, result) ? (
            <Button
              label={
                result.context?.purchaseRequestAt != null
                  ? copy.purchase.backToReport
                  : copy.result.checkAgain
              }
              onPress={checkAgain}
            />
          ) : null}
        </View>
      }
    >
      <ResultBody
        result={result}
        carName={resultCar ? carLabel(resultCar) : null}
        trend={coolantTrend(entries, result)}
        comparison={compareWithPrevious(result, entries)}
        findings={findings}
        repair={<RepairEntry result={result} />}
        onOpenFault={(codigo) => router.push({ pathname: '/falha/[codigo]', params: { codigo } })}
        onXray={(codigo) => router.push({ pathname: '/raio-x', params: { codigo } })}
        onClearCodes={
          state.lastResult?.id === result.id &&
          !state.purchaseInspection &&
          result.context?.purchaseRequestAt == null
            ? () => router.push('/apagar-codigos')
            : undefined
        }
        onCentralTests={
          state.lastResult?.id === result.id &&
          !state.purchaseInspection &&
          result.context?.purchaseRequestAt == null
            ? () => router.push('/testes-central')
            : undefined
        }
      />
      {/* Fora do rodapé fixo: a aba Início já existe; o rodapé fica só com a ação principal. */}
      <Button label={copy.common.backHome} variant="ghost" onPress={() => router.replace('/')} />
    </Screen>
  );
}

type ResultTab = 'SUMMARY' | 'TECH' | 'REPORT';
const RESULT_TABS: ResultTab[] = ['SUMMARY', 'TECH', 'REPORT'];

/** Linha de cobertura: o que foi lido, de onde, e o estado em texto colorido (nunca só cor). */
function CoverageRow({
  title,
  hint,
  status,
  tone,
}: {
  title: string;
  hint: string;
  status: string;
  tone: StatusTone;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.coverRow} accessible accessibilityLabel={`${title}: ${status}`}>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {hint}
        </AppText>
      </View>
      <AppText
        variant="label"
        color={tone === 'neutral' ? colors.textSecondary : statusPalette[tone].foreground}
        style={styles.coverStatus}
      >
        {status}
      </AppText>
    </View>
  );
}

/** Conteúdo do resultado, usado na tela de resultado e no detalhe do histórico. */
export function ResultBody({
  result,
  onOpenFault,
  comparison = null,
  onClearCodes,
  onCentralTests,
  onXray,
  past = false,
  carName = null,
  trend = [],
  findings = [],
  repair = null,
}: {
  result: DiagnosticResult;
  onOpenFault: (code: string) => void;
  /** Abre o Raio-X na peça deste código. */
  onXray?: (code: string) => void;
  /** Aberta pelo histórico: não responde "posso rodar?" no presente. */
  past?: boolean;
  /** Nome do carro na linha de data do cartão de cima. */
  carName?: string | null;
  /** Temperatura do motor nas últimas verificações (mais antiga primeiro). */
  trend?: readonly number[];
  comparison?: Comparison | null;
  /** O que o app achou além dos códigos (ADR 0030); o histórico não passa. */
  findings?: readonly Finding[];
  /** Entrada da prova do conserto (ADR 0033). */
  repair?: ReactNode;
  /** Só na aba Diagnóstico (verificação desta conexão); o histórico não oferece apagar. */
  onClearCodes?: (() => void) | undefined;
  /** Foto da falha e testes da central (ADR 0013), também só desta conexão. */
  onCentralTests?: (() => void) | undefined;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { assessment } = result;
  const severity = copy.severity[assessment.severity];
  const recentlyCleared = readinessView(result.readiness)?.recentlyClearedHint ?? false;
  const lights = useLights(result.id);
  // Luzes têm cartão próprio aqui e troca vencida mora na Manutenção.
  const extra = findings.filter((f) => !/^(light|maintenance|mil)/.test(f.topic));
  const clears = useClears();
  const returned = returnedCodes(clears, {
    startedAt: result.startedAt,
    origin: result.origin,
    carId: result.context?.vehicleId ?? null,
    dtcs: result.context?.purchaseRequestAt != null ? [] : result.dtcs,
  });
  const appClear = clearBefore(clears, {
    startedAt: result.startedAt,
    origin: result.origin,
    carId: result.context?.vehicleId ?? null,
  });
  const freezes = useFreezes();
  // Já lida, ou ainda dá para ler (a mesma conexão que oferece os testes da central).
  const momentOf =
    frameOf(result, freezes) !== null ||
    (!!onCentralTests && result.dtcs.some((d) => d.states.includes('STORED')));
  const [tab, setTab] = useState<ResultTab>('SUMMARY');
  const severityTone = assessmentBadges(assessment)[0]?.tone ?? 'neutral';
  // Autotestes recém-zerados: o topo não fica verde (ADR 0006, adendo). A gravidade não muda.
  const clearedTone = recentlyCleared && severityTone === 'ok' ? 'info' : severityTone;
  // Luz acesa no painel (informada pela pessoa) também tira o verde do topo; a gravidade
  // registrada continua a do scanner.
  const panelTone = lightsTone(lights);
  const heroTone =
    panelTone && (clearedTone === 'ok' || clearedTone === 'info' || clearedTone === 'neutral')
      ? panelTone
      : clearedTone;
  const hero = statusPalette[heroTone];
  const cards = cardsWithFindings(systemCards(result), findings);
  const points =
    cards.filter((c) => c.tone === 'attention' || c.tone === 'serious').length +
    (panelTone ? 1 : 0);
  const topTone: StatusTone =
    points > 0 && (heroTone === 'ok' || heroTone === 'info' || heroTone === 'neutral')
      ? 'attention'
      : heroTone;
  const extraBadges = assessmentBadges(assessment).slice(1);
  const [codes, mil, readiness, battery] = summaryMetrics(result) as [
    SummaryMetric,
    SummaryMetric,
    SummaryMetric,
    SummaryMetric,
  ];
  const rows = systemRows(result, lights);
  const outside = rows.slice(3);
  const r = copy.result;

  return (
    <>
      <Appear index={0}>
        <OverviewHero
          result={result}
          title={points > 0 ? r.overview.points(points) : severity.title}
          tone={topTone}
          icon={points > 0 ? 'warning-outline' : hero.icon}
          carName={carName}
          trend={trend}
        >
          {points > 0 ? <AppText variant="bodyStrong">{severity.title}</AppText> : null}
          {appClear ? (
            <AppText testID="result-cleared-by-app">
              {copy.clearCodes.resultNote(formatDateTime(appClear.at))}
            </AppText>
          ) : recentlyCleared ? (
            <AppText testID="result-recently-cleared">{copy.readiness.recentlyClearedTop}</AppText>
          ) : null}
          {panelTone ? (
            <AppText
              variant="bodyStrong"
              color={statusPalette[panelTone].foreground}
              testID="result-panel-note"
            >
              {copy.dashboard.heroNote}
            </AppText>
          ) : null}
          {extraBadges.length ? (
            <View style={styles.badges}>
              {extraBadges.map((b) => (
                <StatusBadge key={b.label} tone={b.tone} label={b.label} />
              ))}
            </View>
          ) : null}
        </OverviewHero>
      </Appear>

      <SegmentedTabs
        label={r.tabsLabel}
        options={RESULT_TABS.map((t) => ({ value: t, label: r.tabs[t] }))}
        value={tab}
        onChange={setTab}
        testID="result-tab"
      />
      {tab === 'SUMMARY' ? (
        <>
          <Appear index={1}>
            <DriveAdviceCard result={result} past={past} findings={extra} />
          </Appear>

          <DashboardAlerts result={result} />

          <FindingRows findings={extra} />

          {result.dtcs.map((dtc) => (
            <FaultCard
              key={dtc.code}
              dtc={dtc}
              isNew={comparison?.newCodes.has(dtc.code) ?? false}
              onOpen={() => onOpenFault(dtc.code)}
              onXray={onXray ? () => onXray(dtc.code) : undefined}
            />
          ))}

          {appClear?.freeze ? (
            <Card testID="result-kept-freeze">
              <SectionTitle icon="camera-outline">{copy.centralTests.freeze.title}</SectionTitle>
              <AppText color={colors.textSecondary}>{copy.clearCodes.freezeKept}</AppText>
              <FreezeFrameValues dtc={appClear.freeze.dtc} values={appClear.freeze.values} />
            </Card>
          ) : null}

          {returned.length > 0 ? (
            <Card testID="result-returned">
              <SectionTitle icon="refresh-outline">{copy.clearCodes.returnedTitle}</SectionTitle>
              {returned.map((x) => (
                <AppText key={x.code}>
                  {copy.clearCodes.returned(x.code, formatDate(x.lastClearedAt), x.times)}
                </AppText>
              ))}
              <AppText color={colors.textSecondary}>{copy.clearCodes.returnedHint}</AppText>
            </Card>
          ) : null}

          {momentOf ? (
            <NavRow
              icon="play-circle-outline"
              title={copy.moment.entry}
              subtitle={copy.moment.entryHint}
              onPress={() =>
                router.push({ pathname: '/momento', params: { verificacao: result.id } })
              }
              testID="result-moment"
            />
          ) : null}

          <WorkshopCard result={result} />
          {repair}

          <Appear index={2} style={styles.section}>
            <AppText variant="subtitle" accessibilityRole="header">
              {r.overview.systemsTitle}
            </AppText>
            <SystemTiles cards={cards} testID="result-tiles" />
          </Appear>

          <DashboardLightsCard resultId={result.id} />

          <View style={styles.section}>
            <AppText variant="subtitle" accessibilityRole="header">
              {r.nextStepsTitle}
            </AppText>
            <Card>
              <Bullets
                items={[
                  ...(panelTone ? [copy.dashboard.nextStepFirst] : []),
                  // O aviso da luz piscando já está em "Posso rodar?".
                  ...nextStepsFor(assessment, result.dtcs.length).filter(
                    (step) => step !== copy.nextSteps.ATTENTION[2],
                  ),
                ]}
              />
            </Card>
          </View>
          {onClearCodes &&
          (clearableCodes(result).clearable.length > 0 || clearableCodes(result).milOn) ? (
            <NavRow
              icon="flash-off-outline"
              title={copy.clearCodes.entry}
              subtitle={copy.clearCodes.entryHint}
              onPress={onClearCodes}
              testID="result-clear-codes"
            />
          ) : null}

          {onCentralTests ? (
            <NavRow
              icon="camera-outline"
              title={copy.centralTests.entry}
              subtitle={copy.centralTests.entryHint}
              onPress={onCentralTests}
              testID="result-central-tests"
            />
          ) : null}

          {result.context?.purchaseRequestAt == null ? (
            <AskAiCard onPress={() => router.navigate('/ia')} />
          ) : null}

          <MoreInfo text={assessmentSummary(assessment)} label={r.overview.aboutResult} />
        </>
      ) : null}

      {tab === 'TECH' ? (
        <>
          <View style={styles.section}>
            <AppText variant="subtitle" accessibilityRole="header">
              {r.coveredTitle}
            </AppText>
            <Card testID="systems-status">
              <CoverageRow
                title={mil.label}
                hint={r.hints.mil}
                status={mil.value}
                tone={mil.tone}
              />
              <CoverageRow
                title={readiness.label}
                hint={r.hints.readiness}
                status={readiness.value}
                tone={readiness.tone}
              />
              <CoverageRow
                title={codes.label}
                hint={r.hints.codes}
                status={result.dtcs.length > 0 ? r.codesCount(result.dtcs.length) : codes.value}
                tone={codes.tone}
              />
              <CoverageRow
                title={battery.label}
                hint={r.hints.battery}
                status={battery.value}
                tone={battery.tone}
              />
            </Card>
          </View>

          {outside.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="subtitle" accessibilityRole="header">
                {r.outsideTitle}
              </AppText>
              <Card>
                {outside.map((row) => (
                  <CoverageRow
                    key={row.title}
                    title={row.title}
                    hint={row.tone === 'neutral' ? r.hints.outside : copy.dashboard.informedByYou}
                    status={row.tone === 'neutral' ? '—' : row.status}
                    tone={row.tone}
                  />
                ))}
              </Card>
            </View>
          ) : null}

          {assessment.completeness !== 'COMPLETE' || assessment.execution !== 'COMPLETED' ? (
            <Card testID={`completeness-${assessment.completeness}`}>
              <AppText variant="subtitle" accessibilityRole="header">
                {r.incompleteTitle}
              </AppText>
              {assessment.completeness !== 'COMPLETE' ? (
                <AppText>{copy.completeness[assessment.completeness].body}</AppText>
              ) : null}
              {assessment.execution !== 'COMPLETED' ? (
                <AppText>{copy.execution[assessment.execution].body}</AppText>
              ) : null}
              {assessment.incomplete.map(({ request, status }) => (
                <CoverageRow
                  key={request}
                  title={copy.faultQueries[request] ?? request}
                  hint={r.hints.query}
                  status={copy.queryStatus[status]}
                  tone="attention"
                />
              ))}
            </Card>
          ) : null}
          <ReadinessCard readiness={result.readiness} />
          <Card>
            <AppText variant="subtitle" accessibilityRole="header">
              {r.readingsTitle}
            </AppText>
            {READING_ORDER.map((request) => {
              const reading = result.readings[request];
              const label = r.readings[request];
              return reading && label ? (
                <ReadingRow key={request} label={label} reading={reading} />
              ) : null;
            })}
            <ReadingRow label={r.batteryVoltage} reading={result.batteryVoltage} />
          </Card>
          {comparison ? (
            <Card testID="comparison">
              <AppText variant="subtitle" accessibilityRole="header">
                {copy.compare.title(formatDateTime(comparison.previous.result.finishedAt))}
              </AppText>
              {comparison.newCodes.size === 0 && comparison.missingCodes.length === 0 ? (
                <AppText>
                  {result.dtcs.length === 0 ? copy.compare.noneBoth : copy.compare.noChange}
                </AppText>
              ) : null}
              {comparison.newCodes.size > 0 ? (
                <AppText>{copy.compare.newCount(comparison.newCodes.size)}</AppText>
              ) : null}
              {comparison.missingCodes.length > 0 ? (
                <>
                  <AppText>{copy.compare.missing(comparison.missingCodes.join(', '))}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {copy.compare.missingNote}
                  </AppText>
                </>
              ) : null}
            </Card>
          ) : null}
          {result.limitations.length > 0 ? (
            <Card>
              <AppText variant="subtitle" accessibilityRole="header">
                {r.limitationsTitle}
              </AppText>
              <Bullets items={result.limitations.map((l) => copy.limitations[l])} />
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === 'REPORT' ? (
        <>
          <Card testID="result-report">
            <AppText variant="subtitle" accessibilityRole="header">
              {r.reportTitle}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {r.reportHint}
            </AppText>
            <View style={styles.reportBox}>
              <AppText variant="caption" selectable>
                {buildShareText(result, lights)}
              </AppText>
            </View>
          </Card>
          <Button
            label={copy.share.button}
            variant="secondary"
            icon="share-social-outline"
            onPress={() => void Share.share({ message: buildShareText(result, lights) })}
            testID="share-result"
          />
        </>
      ) : null}
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  footer: { gap: spacing.sm },
  bullets: { gap: spacing.sm },
  bullet: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  dtc: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  coverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  coverStatus: { maxWidth: '45%', textAlign: 'right' },
  reportBox: {
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
}));
