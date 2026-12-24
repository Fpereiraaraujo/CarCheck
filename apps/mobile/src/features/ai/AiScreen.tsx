import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Share, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  IconBadge,
  MoreInfo,
  Screen,
  StatusPill,
  TextField,
} from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useHistory } from '@/history/HistoryProvider';
import { useAlertsState } from '@/alerts/store';
import { askIntelligence, gatewayUrl, sendFeedback, type AiAnswer } from '@/intelligence/client';
import { forgetCarAnalysis, saveAnalysis, useAnalysisHistory } from '@/intelligence/history';
import {
  analyzeLocally,
  buildVehicleContext,
  enrichContext,
  focusedPart,
  selectVehicleResults,
  withLiveReadings,
  type VehicleContext,
  type Intent,
} from '@/intelligence/context';
import {
  forgetAccessCode,
  rememberAccessCode,
  useSavedAccessCode,
} from '@/intelligence/accessCode';
import { evidenceText } from '@/intelligence/evidenceText';
import { useObd } from '@/obd/ObdProvider';
import { useMoving } from '@/obd/useMoving';
import { useSensorLog } from '@/obd/sensorLog';
import { useVehicle } from '@/vehicle/vehicle';
import { useTripState, useTrips } from '@/trip/tripRecorder';
import { carStatus, useMaintenance } from '@/maintenance/maintenance';

import { AccessCodeField } from '@/features/shared/AccessCodeField';
import { HeaderIcons } from '@/features/shared/HeaderIcons';
import { SettingsButton } from '@/features/settings/SettingsButton';
import { ActiveCarChip } from '../vehicleSetup/ActiveCarChip';

export function AiScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { foco } = useLocalSearchParams<{ foco?: string }>();
  const vehicle = useVehicle();
  const { entries } = useHistory();
  const { state, service } = useObd();
  const trip = useTripState();
  const trips = useTrips(vehicle?.id ?? '');
  const alerts = useAlertsState();
  const maintenance = useMaintenance();
  const log = useSensorLog();
  const saved = useAnalysisHistory(vehicle?.id ?? '');
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState('');
  const a = copy.ai.intelligence;
  const focusPart = focusedPart(foco);
  const connected = state.connection.step === 'READY';
  const result = vehicle ? (selectVehicleResults(entries, vehicle.id)[0] ?? null) : null;
  const context = vehicle
    ? enrichContext(
        withLiveReadings(
          buildVehicleContext(vehicle, result, connected, foco),
          vehicle.id,
          log,
          state.origin,
          nowMs(),
        ),
        vehicle.id,
        alerts.alerts,
        carStatus(maintenance.cars[vehicle.id], vehicle.odometerKm, nowMs()),
        trips,
        foco,
      )
    : null;
  const analysis = context ? analyzeLocally(context) : null;
  const moving = useMoving();
  const online = !!gatewayUrl();
  const hasEvidence = (analysis?.available ?? 0) > 0;
  const localReport =
    context && analysis
      ? [
          copy.ai.title,
          `${context.vehicle.make} ${context.vehicle.model} ${context.vehicle.year ?? ''}`,
          context.checkedAt === null ? a.noReading : a.checkedAt(formatDateTime(context.checkedAt)),
          analysis.summary,
          ...analysis.findings,
          ...context.evidence.map(
            (e) => `${e.label}: ${evidenceText(e)} · ${evidenceDescription(e)}`,
          ),
          ...context.limitations,
        ].join('\n')
      : '';
  const restricted = trip.status === 'RUNNING' || moving;
  const showAnalysis = hasEvidence || (analysis?.findings.length ?? 0) > 0;
  const checkCar = (
    <Button
      label={copy.home.checkCar}
      variant={hasEvidence ? 'secondary' : 'primary'}
      onPress={() => {
        if (state.purchaseInspection) router.push('/comprar');
        else if (connected) {
          service.runDiagnostic();
          router.push('/diagnostico');
        } else router.push('/conexao');
      }}
      disabled={restricted}
    />
  );
  return (
    <Screen
      title={copy.ai.title}
      inTabs
      testID="ai-screen"
      headerLeft={<HeaderIcons testID="ai-header-ai" />}
      headerRight={<SettingsButton testID="ai-settings" />}
    >
      <ActiveCarChip car={vehicle} testID="ai-car" />
      {focusPart ? (
        <StatusPill
          tone="info"
          label={a.partTitle(copy.xray.parts[focusPart].name)}
          testID="ai-part"
        />
      ) : null}
      {!showAnalysis ? (
        <EmptyState
          icon="sparkles-outline"
          title={vehicle ? a.emptyTitle : a.noCar}
          body={a.emptyBody}
          testID="ai-empty"
        >
          {checkCar}
        </EmptyState>
      ) : null}
      {showAnalysis ? (
        <Card>
          <View style={styles.row}>
            <IconBadge name="sparkles-outline" />
            <View style={styles.flex}>
              <AppText variant="subtitle">
                {online ? a.localTitle : copy.purchase.localOnly}
              </AppText>
              <StatusPill tone="neutral" label={connected ? a.connected : a.disconnected} />
            </View>
          </View>
          {context?.checkedAt != null ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {a.checkedAt(formatDateTime(context.checkedAt))}
            </AppText>
          ) : null}
          <AppText variant="bodyStrong">{analysis?.summary ?? a.noCar}</AppText>
          <MoreInfo text={a.stoppedOnly} />
          {analysis?.findings.map((finding) => (
            <AppText key={finding}>{finding}</AppText>
          ))}
          {analysis ? (
            <AppText color={colors.textSecondary}>{a.evidenceCount(analysis.available)}</AppText>
          ) : null}
          <Button
            label={a.analyze}
            onPress={() => setExpanded((previous) => !previous)}
            testID="ai-analyze"
            disabled={!context || restricted}
            variant={hasEvidence ? 'primary' : 'secondary'}
          />
          {expanded && context && analysis && !restricted ? (
            <View style={styles.details} testID="ai-local-result">
              <AppText variant="subtitle">{a.evidence}</AppText>
              {context.evidence.map((e) => (
                <View key={e.id} style={styles.details}>
                  <AppText variant="bodyStrong">{e.label}</AppText>
                  <AppText color={colors.textSecondary}>{evidenceText(e)}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {evidenceDescription(e)}
                  </AppText>
                </View>
              ))}
              {context.limitations.length ? (
                <MoreInfo label={copy.ai.limitations} text={context.limitations} />
              ) : null}
              <Button
                label={a.report}
                variant="secondary"
                onPress={() => void Share.share({ message: localReport })}
              />
              {vehicle ? (
                <Button
                  label={a.saveAnalysis}
                  variant="ghost"
                  onPress={() => {
                    const at = nowMs();
                    saveAnalysis({
                      vehicleId: vehicle.id,
                      id: `local-${at}`,
                      at,
                      source: 'LOCAL',
                      report: localReport.slice(0, 20000),
                    });
                    setNotice(a.analysisSaved);
                  }}
                />
              ) : null}
              {notice ? <AppText accessibilityLiveRegion="polite">{notice}</AppText> : null}
            </View>
          ) : null}
          {!result ? checkCar : null}
        </Card>
      ) : null}
      {vehicle && !restricted && online && hasEvidence ? (
        <Card>
          <Button
            label={a.askAnalysis}
            variant="secondary"
            onPress={() => router.navigate({ pathname: '/ia', params: { foco: 'analysis' } })}
          />
          <Button
            label={a.askCodes}
            variant="secondary"
            onPress={() => router.navigate({ pathname: '/ia', params: { foco: 'codes' } })}
          />
          <Button
            label={a.askTemperature}
            variant="secondary"
            onPress={() =>
              router.navigate({ pathname: '/ia', params: { foco: 'sensor:COOLANT_TEMP' } })
            }
          />
          <Button
            label={a.askElectrical}
            variant="secondary"
            onPress={() =>
              router.navigate({
                pathname: '/ia',
                params: { foco: 'sensor:CONTROL_MODULE_VOLTAGE' },
              })
            }
          />
          <Button
            label={a.askMaintenance}
            variant="secondary"
            onPress={() => router.navigate({ pathname: '/ia', params: { foco: 'maintenance' } })}
          />
          <Button
            label={a.askTrip}
            variant="secondary"
            onPress={() => router.navigate({ pathname: '/ia', params: { foco: 'trip' } })}
          />
        </Card>
      ) : null}
      {vehicle && context && online && !restricted ? (
        <Conversation
          key={`${vehicle.id}:${foco ?? ''}`}
          vehicleId={vehicle.id}
          context={context}
          focus={foco}
        />
      ) : null}
      {vehicle && !restricted && saved.length > 0 ? (
        <Card>
          <AppText variant="subtitle">{a.history}</AppText>
          {saved.map((entry) => (
            <View key={entry.id} style={styles.details}>
              <AppText variant="bodyStrong">
                {entry.source === 'AI' ? a.aiSaved : a.localSaved} · {formatDateTime(entry.at)}
              </AppText>
              <AppText numberOfLines={4}>{entry.report}</AppText>
              <Button
                label={a.shareAnalysis}
                variant="ghost"
                onPress={() => void Share.share({ message: entry.report })}
              />
            </View>
          ))}
          <Button
            label={a.clearHistory}
            variant="ghost"
            onPress={() =>
              Alert.alert(a.clearHistory, undefined, [
                { text: copy.common.cancel, style: 'cancel' },
                {
                  text: a.clearHistory,
                  style: 'destructive',
                  onPress: () => forgetCarAnalysis(vehicle.id),
                },
              ])
            }
          />
        </Card>
      ) : null}
      <Button
        label={copy.vehicleSetup.welcomePurchase}
        icon="pricetag-outline"
        variant="secondary"
        onPress={() => router.push('/comprar')}
        testID="ai-purchase"
      />
      <MoreInfo text={a.scope} />
    </Screen>
  );
}

export function Conversation({
  vehicleId,
  context,
  focus,
}: {
  vehicleId: string;
  context: VehicleContext;
  focus: string | undefined;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const a = copy.ai.intelligence;
  const url = gatewayUrl();
  const part = focusedPart(focus);
  const [typed, setTyped] = useState('');
  const token = useSavedAccessCode() || typed.trim();
  const [question, setQuestion] = useState(
    focus === 'purchase'
      ? copy.purchase.aiQuestion
      : focus === 'analysis'
        ? a.askAnalysis
        : focus === 'codes'
          ? a.askCodes
          : focus === 'maintenance'
            ? a.askMaintenance
            : focus === 'trip'
              ? a.askTrip
              : focus === 'sensor:COOLANT_TEMP'
                ? a.askTemperature
                : focus === 'sensor:CONTROL_MODULE_VOLTAGE'
                  ? a.askElectrical
                  : part
                    ? copy.xray.ask.aiQuestion(
                        copy.xray.parts[part].name.toLowerCase(),
                        partCodes(context),
                      )
                    : focus
                      ? a.explain
                      : '',
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [messages, setMessages] = useState<
    { question: string; answer: AiAnswer; evidence: VehicleContext['evidence'] }[]
  >([]);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  async function ask() {
    if (!url || !token || !question.trim() || abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    const timer = setTimeout(() => controller.abort(), 25000);
    setBusy(true);
    setNotice('');
    const submitted = question.trim();
    const intent: Intent =
      focus === 'purchase'
        ? 'purchase'
        : focus === 'analysis'
          ? 'analysis'
          : focus?.startsWith('dtc:') || focus === 'codes'
            ? 'dtc'
            : focus?.startsWith('sensor:')
              ? 'sensor'
              : part
                ? 'component'
                : focus === 'trip'
                  ? 'trip'
                  : focus?.startsWith('alert:')
                    ? 'alert'
                    : 'question';
    try {
      const answer = await askIntelligence(
        url,
        token,
        vehicleId,
        intent,
        submitted,
        context,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        rememberAccessCode(token);
        setMessages((prior) =>
          [...prior, { question: submitted, answer, evidence: context.evidence }].slice(-10),
        );
        setQuestion('');
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'UNAUTHORIZED') forgetAccessCode();
      setNotice(code === 'LIMIT' ? a.quota : code === 'UNAUTHORIZED' ? a.badCode : a.failure);
    } finally {
      clearTimeout(timer);
      abort.current = null;
      setBusy(false);
    }
  }
  return (
    <Card>
      <AppText variant="subtitle">{a.onlineTitle}</AppText>
      {!url ? (
        <AppText color={colors.textSecondary}>{a.notConfigured}</AppText>
      ) : (
        <>
          <AccessCodeField
            value={typed}
            onChange={(value) => {
              abort.current?.abort();
              setMessages([]);
              setTyped(value);
            }}
          />
          {messages.map(({ question: asked, answer, evidence }, index) => (
            <View key={`${answer.requestId}:${index}`} style={styles.details}>
              <AppText variant="bodyStrong">{asked}</AppText>
              <AppText>{answer.summary}</AppText>
              {SECTIONS.map((section) =>
                answer[section].length ? (
                  <View key={section} style={styles.details}>
                    <AppText variant="bodyStrong" accessibilityRole="header">
                      {a.sections[section]}
                    </AppText>
                    {answer[section].map((item, i) => (
                      <AppText key={`${i}:${item}`}>• {item}</AppText>
                    ))}
                  </View>
                ) : null,
              )}
              {context.severity ? (
                <View style={styles.details}>
                  <AppText variant="bodyStrong" accessibilityRole="header">
                    {a.severityTitle}
                  </AppText>
                  <AppText>{copy.severity[context.severity].title}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {a.severityScope}
                  </AppText>
                </View>
              ) : null}
              <AppText variant="caption" color={colors.textSecondary}>
                {a.sources}
              </AppText>
              {answer.evidence.map((id) => (
                <AppText key={id} variant="caption">
                  {evidence.find((e) => e.id === id)?.label ?? id}
                </AppText>
              ))}
              <Button
                label={a.shareAnalysis}
                variant="secondary"
                onPress={() => void Share.share({ message: answerReport(answer, evidence) })}
              />
              <Button
                label={a.saveAnalysis}
                variant="ghost"
                onPress={() => {
                  saveAnalysis({
                    vehicleId,
                    id: answer.requestId,
                    at: answer.generatedAt,
                    source: 'AI',
                    report: answerReport(answer, evidence).slice(0, 20000),
                  });
                  setNotice(a.analysisSaved);
                }}
              />
              <AppText variant="caption">{a.feedback}</AppText>
              <Button
                label={a.useful}
                variant="ghost"
                onPress={() =>
                  void sendFeedback(url, token, answer.requestId, true)
                    .then(() => setNotice(a.feedbackSaved))
                    .catch(() => setNotice(a.failure))
                }
              />
              <Button
                label={a.notUseful}
                variant="ghost"
                onPress={() =>
                  void sendFeedback(url, token, answer.requestId, false)
                    .then(() => setNotice(a.feedbackSaved))
                    .catch(() => setNotice(a.failure))
                }
              />
            </View>
          ))}
          <TextField
            label={a.question}
            value={question}
            onChangeText={setQuestion}
            multiline
            maxLength={1000}
            testID="ai-question"
          />
          <AppText variant="caption" color={colors.textSecondary}>
            {a.consent}
          </AppText>
          <Button
            label={busy ? a.processing : a.send}
            onPress={() => void ask()}
            disabled={busy || !token || !question.trim()}
            testID="ai-send"
          />
          {notice ? <AppText accessibilityLiveRegion="polite">{notice}</AppText> : null}
          {messages.length ? (
            <Button
              label={a.clear}
              variant="ghost"
              disabled={busy}
              onPress={() => setMessages([])}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

/** A resposta sempre na mesma ordem: o que se sabe, o que pode ser, o que falta e o que fazer. */
const SECTIONS = [
  'findings',
  'possibleCauses',
  'missingData',
  'recommendedChecks',
  'limitations',
] as const;

const partCodes = (context: VehicleContext): string =>
  [...new Set(context.evidence.filter((e) => e.id.startsWith('dtc:')).map((e) => e.label))].join(
    ', ',
  );

function answerReport(answer: AiAnswer, evidence: VehicleContext['evidence']): string {
  const a = copy.ai.intelligence;
  return [
    copy.ai.title,
    formatDateTime(answer.generatedAt),
    answer.summary,
    ...answer.findings,
    ...answer.possibleCauses,
    ...answer.recommendedChecks,
    ...answer.missingData,
    ...answer.limitations,
    a.sources,
    ...answer.evidence.map((id) => evidence.find((item) => item.id === id)?.label ?? id),
    `${answer.model} · ${answer.promptVersion}`,
  ].join('\n');
}

function evidenceDescription(e: VehicleContext['evidence'][number]): string {
  const a = copy.ai.intelligence;
  const statuses: Record<string, string> = {
    ...copy.queryStatus,
    OK: a.readingAvailable,
    REFERENCE: a.reference,
    STALE: copy.common.stale,
    NOT_REQUESTED: copy.common.notRequested,
  };
  const kinds: Record<string, string> = a.valueKind;
  return [
    a.sourceLabels[e.source],
    statuses[e.status] ?? copy.common.unavailable,
    e.kind && kinds[e.kind],
    e.at !== null && formatDateTime(e.at),
  ]
    .filter(Boolean)
    .join(' · ');
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
  details: { gap: spacing.xs },
}));
