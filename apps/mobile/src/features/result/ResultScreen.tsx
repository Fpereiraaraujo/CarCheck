import type { DiagnosticResult } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Share, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useLights } from '@/dashboard/dashboardLights';
import {
  AppText,
  Button,
  Card,
  MetricTile,
  ReadingRow,
  Screen,
  SectionTitle,
  StatusBadge,
  StatusRow,
} from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { Appear, PopIn } from '@/design-system/motion';
import { radius, spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { compareWithPrevious, type Comparison } from '@/history/compare';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';

import { DashboardAlerts, DashboardLightsCard, lightsTone } from '../dashboard/DashboardLights';
import { attachResult, canAttach, usePurchaseDraft } from '../purchase/purchaseDraft';
import { useGoBack } from '../shared/navigation';
import { assessmentBadges, assessmentSummary, nextStepsFor } from './assessmentView';
import { ReadinessCard } from './ReadinessCard';
import { readinessView } from './readinessView';
import { buildShareText } from './shareText';
import { summaryMetrics, systemRows } from './summaryMetrics';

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
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const { state, service } = useObd();
  const result = state.lastResult;
  const { entries } = useHistory();
  const purchase = usePurchaseDraft();

  if (!result) {
    return (
      <Screen title={copy.result.screenTitle} origin={state.origin} onBack={goBack}>
        <Card>
          <AppText variant="subtitle" accessibilityRole="header">
            {copy.result.emptyTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{copy.result.emptyBody}</AppText>
          <Button label={copy.home.checkCar} onPress={() => router.replace('/conexao')} />
        </Card>
      </Screen>
    );
  }

  const checkAgain = () => {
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
      onBack={() => router.replace('/')}
      testID="result-screen"
      footer={
        <View style={styles.footer}>
          {purchase && canAttach(purchase, result.finishedAt, result.id) ? (
            <Button
              label={copy.purchase.backToReport}
              icon="document-text-outline"
              onPress={() => {
                attachResult(purchase, result.id);
                // O roteiro já está na pilha: volta até ele em vez de abrir outro por cima.
                router.dismissTo('/comprar');
              }}
              testID="result-back-to-purchase"
            />
          ) : null}
          <Button label={copy.result.checkAgain} onPress={checkAgain} />
          <Button
            label={copy.common.backHome}
            variant="ghost"
            onPress={() => router.replace('/')}
          />
        </View>
      }
    >
      <ResultBody
        result={result}
        comparison={compareWithPrevious(result, entries)}
        onOpenFault={(codigo) => router.push({ pathname: '/falha/[codigo]', params: { codigo } })}
      />
    </Screen>
  );
}

/** Conteúdo do resultado, usado na tela de resultado e no detalhe do histórico. */
export function ResultBody({
  result,
  onOpenFault,
  comparison = null,
}: {
  result: DiagnosticResult;
  onOpenFault: (code: string) => void;
  comparison?: Comparison | null;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const { assessment } = result;
  const severity = copy.severity[assessment.severity];
  const recentlyCleared = readinessView(result.readiness)?.recentlyClearedHint ?? false;
  const lights = useLights(result.id);
  const [detailsOpen, setDetailsOpen] = useState(false);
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
  return (
    <>
      <Appear index={0}>
        <Card glow testID={`severity-${assessment.severity}`}>
          <View style={styles.hero}>
            <PopIn>
              <View
                style={[
                  styles.heroIcon,
                  {
                    backgroundColor: statusPalette[heroTone].background,
                    boxShadow: `0 0 28px ${statusPalette[heroTone].foreground}55`,
                  },
                ]}
              >
                <Ionicons
                  name={statusPalette[heroTone].icon}
                  size={56}
                  color={statusPalette[heroTone].foreground}
                  importantForAccessibility="no"
                />
              </View>
            </PopIn>
            <AppText variant="title" accessibilityRole="header" style={styles.center}>
              {severity.title}
            </AppText>
            {recentlyCleared ? (
              <View style={styles.topHint} testID="result-recently-cleared">
                <Ionicons
                  name={statusPalette.info.icon}
                  size={20}
                  color={statusPalette.info.foreground}
                  importantForAccessibility="no"
                />
                <AppText style={styles.hintText}>{copy.readiness.recentlyClearedTop}</AppText>
              </View>
            ) : null}
            {panelTone ? (
              <AppText
                variant="bodyStrong"
                color={statusPalette[panelTone].foreground}
                style={styles.center}
                testID="result-panel-note"
              >
                {copy.dashboard.heroNote}
              </AppText>
            ) : null}
            <AppText color={colors.textSecondary} style={styles.center}>
              {assessmentSummary(assessment)}
            </AppText>
            <View style={[styles.badges, styles.centerRow]}>
              {assessmentBadges(assessment).map((b, i) => (
                <StatusBadge key={b.label} tone={i === 0 ? clearedTone : b.tone} label={b.label} />
              ))}
            </View>
            <AppText variant="caption" color={colors.textSecondary} style={styles.center}>
              {copy.result.readAt(formatDateTime(result.finishedAt))}
            </AppText>
          </View>
        </Card>
      </Appear>

      <Appear index={1}>
        <View style={styles.tiles} testID="result-tiles">
          {summaryMetrics(result).map((m) => (
            <MetricTile
              key={m.key}
              icon={m.icon}
              label={m.label}
              value={m.value}
              tone={m.tone}
              testID={`result-${m.key}`}
            />
          ))}
        </View>
      </Appear>

      <DashboardAlerts result={result} />

      {result.dtcs.length > 0 ? (
        <Card>
          <SectionTitle icon="warning-outline">{copy.result.faultsTitle}</SectionTitle>
          {result.dtcs.map((dtc) => (
            <View key={dtc.code} style={styles.dtc} testID={`dtc-${dtc.code}`}>
              <AppText variant="bodyStrong">{copy.result.faultCode(dtc.code)}</AppText>
              {copy.fault.explain(dtc.code) ? (
                <AppText>{copy.fault.explain(dtc.code)?.title}</AppText>
              ) : null}
              <AppText color={colors.textSecondary}>
                {copy.fault.heading(copy.dtcSystems[dtc.system])}
              </AppText>
              <View style={styles.badges}>
                {comparison?.newCodes.has(dtc.code) ? (
                  <StatusBadge tone="info" label={copy.compare.newCode} />
                ) : null}
                {dtc.states.map((st) => (
                  <StatusBadge
                    key={st}
                    tone={st === 'PENDING' ? 'info' : 'attention'}
                    label={copy.dtcStates[st].label}
                  />
                ))}
              </View>
              <Button
                label={copy.result.seeDetails}
                variant="secondary"
                accessibilityHint={copy.result.faultCode(dtc.code)}
                onPress={() => onOpenFault(dtc.code)}
              />
            </View>
          ))}
        </Card>
      ) : null}

      <DashboardLightsCard resultId={result.id} />

      {assessment.completeness !== 'COMPLETE' || assessment.execution !== 'COMPLETED' ? (
        <Card testID={`completeness-${assessment.completeness}`}>
          <AppText variant="subtitle" accessibilityRole="header">
            {copy.result.incompleteTitle}
          </AppText>
          {assessment.completeness !== 'COMPLETE' ? (
            <AppText>{copy.completeness[assessment.completeness].body}</AppText>
          ) : null}
          {assessment.execution !== 'COMPLETED' ? (
            <AppText>{copy.execution[assessment.execution].body}</AppText>
          ) : null}
          {assessment.incomplete.map(({ request, status }) => (
            <View
              key={request}
              style={styles.row}
              accessible
              accessibilityLabel={`${copy.faultQueries[request] ?? request}: ${copy.queryStatus[status]}`}
            >
              <AppText>{copy.faultQueries[request] ?? request}</AppText>
              <AppText variant="bodyStrong">{copy.queryStatus[status]}</AppText>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.result.nextStepsTitle}
        </AppText>
        <Bullets
          items={[
            ...(panelTone ? [copy.dashboard.nextStepFirst] : []),
            ...nextStepsFor(assessment, result.dtcs.length),
          ]}
        />
      </Card>

      <Button
        label={detailsOpen ? copy.result.hideDetails : copy.result.showDetails}
        variant="ghost"
        icon={detailsOpen ? 'chevron-up-outline' : 'chevron-down-outline'}
        onPress={() => setDetailsOpen((v) => !v)}
        testID="result-details-toggle"
      />

      {detailsOpen ? (
        <>
          <Card testID="systems-status">
            <SectionTitle icon="layers-outline">{copy.summary.systemsTitle}</SectionTitle>
            {systemRows(result, lights).map((row) => (
              <StatusRow key={row.title} title={row.title} status={row.status} tone={row.tone} />
            ))}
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

          <ReadinessCard readiness={result.readiness} />

          <Card>
            <AppText variant="subtitle" accessibilityRole="header">
              {copy.result.readingsTitle}
            </AppText>
            {READING_ORDER.map((request) => {
              const reading = result.readings[request];
              const label = copy.result.readings[request];
              return reading && label ? (
                <ReadingRow key={request} label={label} reading={reading} />
              ) : null;
            })}
            <ReadingRow label={copy.result.batteryVoltage} reading={result.batteryVoltage} />
          </Card>

          {result.limitations.length > 0 ? (
            <Card>
              <AppText variant="subtitle" accessibilityRole="header">
                {copy.result.limitationsTitle}
              </AppText>
              <Bullets items={result.limitations.map((l) => copy.limitations[l])} />
            </Card>
          ) : null}
        </>
      ) : null}

      <Button
        label={copy.share.button}
        variant="secondary"
        icon="share-social-outline"
        onPress={() => void Share.share({ message: buildShareText(result, lights) })}
        testID="share-result"
      />
    </>
  );
}

const useStyles = makeStyles(({ colors, statusPalette }) => ({
  footer: { gap: spacing.sm },
  bullets: { gap: spacing.sm },
  bullet: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dtc: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hero: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  center: { textAlign: 'center' },
  // flexShrink (não flex: 1): no Android, flex: 1 numa linha dentro de coluna centralizada
  // media o texto sem quebra e deixava um vão embaixo.
  hintText: { flexShrink: 1 },
  topHint: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: statusPalette.info.background,
  },
  centerRow: { justifyContent: 'center' },
  heroIcon: {
    width: 104,
    height: 104,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
}));
