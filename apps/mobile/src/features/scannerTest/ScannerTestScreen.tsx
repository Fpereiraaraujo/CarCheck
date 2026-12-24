import {
  summarizeTrace,
  type ConnectionState,
  type KLineModuleResult,
  type KLineProbeOutcome,
  type ProbeOutcome,
  type ProbeReply,
} from '@carcheck/obd-core';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  BulletList,
  Button,
  Card,
  MoreInfo,
  Screen,
  StatusBadge,
} from '@/design-system/components';
import { nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useObd } from '@/obd/ObdProvider';
import { getGarage, useVehicle, vehicleName, type Car } from '@/vehicle/vehicle';
import {
  hasProbeFamily,
  saveModuleCoverage,
  type CoverageMethod,
} from '../expanded/moduleCoverage';

import { useGoBack } from '../shared/navigation';
import { buildConversationText, summaryLines, TEST_READINGS } from './conversationReport';
import { shareConversation } from './shareConversation';

const t = copy.scannerTest;
const coverage = copy.manufacturerCoverage;
type PendingCoverage = {
  connection: Extract<ConnectionState, { step: 'READY' }>;
  car: Car;
  method: CoverageMethod;
  outcome: ProbeOutcome | KLineProbeOutcome;
  at: number;
};
function activeCar(): Car | null {
  const garage = getGarage();
  return garage.cars.find((car) => car.id === garage.activeId) ?? null;
}

/** O que mostrar de um módulo: resposta com dados vence recusa, que vence silêncio. */
function bestReply(a: ProbeReply, b: ProbeReply): ProbeReply {
  const rank = { DATA: 0, NEGATIVE: 1, ERROR: 2, NO_DATA: 3 } as const;
  return rank[a.kind] <= rank[b.kind] ? a : b;
}

function klineStatus(m: KLineModuleResult): 'FOUND' | 'REFUSED' | 'INIT_ERROR' | 'NO_REPLY' {
  if (m.init === 'ERROR') return 'INIT_ERROR';
  if (m.init === 'NO_REPLY') return 'NO_REPLY';
  if (m.reads.some((r) => r.kind === 'DATA')) return 'FOUND';
  if (m.reads.some((r) => r.kind === 'NEGATIVE')) return 'REFUSED';
  return 'INIT_ERROR';
}

/**
 * A procura de módulos usa endereços ainda não confirmados em outros carros: fica fora da versão
 * da loja (ADR 0026).
 */
const moduleSearchAvailable = (): boolean => process.env.EXPO_PUBLIC_CARCHECK_STORE !== '1';

/** Por que a procura não começou (motor ligado, carro andando...). */
function ProbeRefusal({ outcome }: { outcome: ProbeOutcome | KLineProbeOutcome | null }) {
  if (!outcome || !(outcome.status in copy.probe.refused)) return null;
  return (
    <AppText accessibilityRole="alert" testID="probe-refused">
      {copy.probe.refused[outcome.status as keyof typeof copy.probe.refused]}
    </AppText>
  );
}

/** Nome do arquivo com a data e a hora de agora (fora do componente: não é cálculo de tela). */
function fileName(): string {
  const d = new Date(nowMs());
  const pad = (n: number) => String(n).padStart(2, '0');
  return `raiox-motor-gravacao-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.txt`;
}

/** Primeiro teste com o scanner: o que o adaptador e o carro respondem + gravação. */
export function ScannerTestScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const { state, service } = useObd();
  const car = useVehicle();
  const scanInFlight = useRef(false);
  const [pending, setPending] = useState<PendingCoverage | null>(null);
  const [coverageNotice, setCoverageNotice] = useState<{
    connection: ConnectionState;
    car: Car;
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [probe, setProbe] = useState<ProbeOutcome | null>(null);

  const [kline, setKline] = useState<KLineProbeOutcome | null>(null);
  const [klineRunning, setKlineRunning] = useState(false);
  // A captura observa exclusivamente a sondagem que a pessoa já pediu.
  // Não acrescenta comandos, nem atribui a resposta a um carro trocado durante o teste.
  const observe = (
    method: CoverageMethod,
    before: typeof state,
    selected: Car | null,
    outcome: ProbeOutcome | KLineProbeOutcome | null,
  ) => {
    const current = service.getState();
    if (
      selected &&
      hasProbeFamily(selected) &&
      activeCar() === selected &&
      before.origin === 'REAL' &&
      current.origin === 'REAL' &&
      !before.purchaseInspection &&
      !current.purchaseInspection &&
      before.connection.step === 'READY' &&
      before.connection === current.connection &&
      before.connection.capabilities.protocol &&
      outcome?.status === 'DONE' &&
      outcome.restored
    )
      setPending({ connection: before.connection, car: selected, method, outcome, at: nowMs() });
  };
  const runKLine = async () => {
    if (!moduleSearchAvailable() || scanInFlight.current) return;
    scanInFlight.current = true;
    const before = service.getState();
    const selected = activeCar();
    setPending(null);
    setCoverageNotice(null);
    setKlineRunning(true);
    setKline(null);
    try {
      const out = await service.probeKLine().catch(() => null);
      setKline(out);
      observe('KLINE', before, selected, out);
    } finally {
      setKlineRunning(false);
      scanInFlight.current = false;
    }
  };

  const runProbe = async () => {
    if (!moduleSearchAvailable() || scanInFlight.current) return;
    scanInFlight.current = true;
    const before = service.getState();
    const selected = activeCar();
    setPending(null);
    setCoverageNotice(null);
    setProbing(true);
    setProbe(null);
    try {
      const out = await service.probeModules().catch(() => null);
      setProbe(out);
      observe('CAN', before, selected, out);
    } finally {
      setProbing(false);
      scanInFlight.current = false;
    }
  };
  const saveCoverage = () => {
    const current = service.getState();
    if (
      !moduleSearchAvailable() ||
      !pending ||
      scanInFlight.current ||
      current.origin !== 'REAL' ||
      current.purchaseInspection ||
      current.connection !== pending.connection ||
      activeCar() !== pending.car
    )
      return;
    const ok = saveModuleCoverage(
      pending.car,
      pending.connection.capabilities.protocol,
      pending.method,
      pending.outcome,
      current.origin,
      pending.at,
    );
    setCoverageNotice({
      connection: pending.connection,
      car: pending.car,
      text: ok ? coverage.saved : coverage.failed,
    });
    setPending(null);
  };

  const { connection, adapter } = state;
  const ready = connection.step === 'READY';
  const capabilities = ready ? connection.capabilities : null;
  const trace = service.exportConversation();
  const summary = trace ? summarizeTrace(trace) : null;

  const share = async () => {
    if (!trace || !summary) return;
    setBusy(true);
    setNotice(null);
    const text = buildConversationText({
      trace,
      summary,
      adapter,
      capabilities,
      appVersion: Constants.expoConfig?.version ?? '?',
    });
    const outcome = await shareConversation(text, fileName(), t.fileTitle);
    setBusy(false);
    if (outcome === 'TEXT_FALLBACK') setNotice(t.shareTextFallback);
    if (outcome === 'FAILED') setNotice(t.shareFailed);
  };

  return (
    <Screen
      title={t.title}
      origin={state.origin}
      onBack={goBack}
      info={t.intro}
      testID="scanner-test-screen"
    >
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {t.safetyTitle}
        </AppText>
        <BulletList items={t.safety} />
      </Card>

      {ready && state.purchaseInspection ? (
        <Card>
          <AppText>{copy.purchase.inspectionAlert}</AppText>
        </Card>
      ) : null}

      {ready && !state.purchaseInspection && moduleSearchAvailable() ? (
        <Card testID="probe-card">
          <AppText variant="subtitle" accessibilityRole="header">
            {copy.probe.title}
          </AppText>
          <MoreInfo text={copy.probe.intro} />
          {probe?.status === 'DONE'
            ? probe.modules.map((m) => {
                const best = bestReply(m.uds, m.kwp);
                return (
                  <View key={m.module} style={styles.probeRow} testID={`probe-${m.module}`}>
                    <AppText variant="bodyStrong" style={styles.flex}>
                      {copy.probe.modules[m.module]}
                    </AppText>
                    <StatusBadge
                      tone={
                        best.kind === 'DATA' ? 'ok' : best.kind === 'NEGATIVE' ? 'info' : 'neutral'
                      }
                      label={copy.probe.status[best.kind]}
                    />
                  </View>
                );
              })
            : null}
          {probe &&
          probe.status !== 'CANCELLED' &&
          (probe.status === 'CONNECTION_LOST' || ('restored' in probe && !probe.restored)) ? (
            <AppText>{copy.probe.restoreFailed}</AppText>
          ) : null}
          <ProbeRefusal outcome={probe} />
          <Button
            label={probing ? copy.probe.running : copy.probe.action}
            variant="secondary"
            disabled={probing || klineRunning}
            onPress={() => void runProbe()}
            testID="probe-run"
          />
          <AppText variant="bodyStrong">{copy.probe.kline.title}</AppText>
          <MoreInfo text={copy.probe.kline.intro} />
          {kline?.status === 'DONE'
            ? kline.modules.map((m) => {
                const st = klineStatus(m);
                return (
                  <View key={m.module} style={styles.probeRow} testID={`kline-${m.module}`}>
                    <AppText variant="bodyStrong" style={styles.flex}>
                      {copy.probe.modules[m.module]}
                    </AppText>
                    <StatusBadge
                      tone={st === 'FOUND' ? 'ok' : st === 'REFUSED' ? 'info' : 'neutral'}
                      label={copy.probe.kline.status[st]}
                    />
                  </View>
                );
              })
            : null}
          {kline &&
          kline.status !== 'CANCELLED' &&
          (kline.status === 'CONNECTION_LOST' || ('restored' in kline && !kline.restored)) ? (
            <AppText>{copy.probe.restoreFailed}</AppText>
          ) : null}
          <ProbeRefusal outcome={kline} />
          <Button
            label={klineRunning ? copy.probe.kline.running : copy.probe.kline.action}
            variant="secondary"
            disabled={klineRunning || probing}
            onPress={() => void runKLine()}
            testID="kline-run"
          />
          {pending &&
          pending.connection === connection &&
          pending.car === car &&
          state.origin === 'REAL' ? (
            <Card testID="module-coverage-confirm">
              <AppText variant="bodyStrong">{coverage.method[pending.method]}</AppText>
              <AppText>
                {vehicleName(pending.car)} · {copy.expanded.engine(pending.car.engine)}
              </AppText>
              <AppText variant="caption">{coverage.scope}</AppText>
              <Button
                label={coverage.confirm}
                onPress={saveCoverage}
                testID="module-coverage-save"
              />
            </Card>
          ) : null}
          {coverageNotice &&
          coverageNotice.connection === connection &&
          coverageNotice.car === car ? (
            <AppText variant="caption">{coverageNotice.text}</AppText>
          ) : null}
        </Card>
      ) : null}

      <Card testID="scanner-test-status">
        <AppText variant="subtitle" accessibilityRole="header">
          {t.adapterTitle}
        </AppText>
        {ready ? (
          <AppText variant="bodyStrong">{t.connectedTo(connection.device.name)}</AppText>
        ) : (
          <AppText color={colors.textSecondary}>{t.notConnected}</AppText>
        )}
        {adapter ? (
          <>
            <Row label={t.reportedId} value={adapter.reportedId ?? t.unknown} />
            <AppText variant="caption" color={colors.textSecondary}>
              {t.reportedIdNote}
            </AppText>
            <Row
              label={t.voltage}
              value={
                adapter.voltage !== null
                  ? t.voltageValue(adapter.voltage.toFixed(1).replace('.', ','))
                  : t.unknown
              }
            />
            <Row label={t.headers} value={adapter.headersEnabled ? t.yes : t.no} />
          </>
        ) : null}
        {capabilities ? (
          <Row label={t.protocol} value={capabilities.protocol ?? t.unknown} />
        ) : null}
        <Button
          label={ready ? t.reconnect : t.connect}
          variant={ready ? 'ghost' : 'primary'}
          icon="bluetooth"
          onPress={() => router.push({ pathname: '/conexao', params: { destino: 'teste' } })}
          testID="scanner-test-connect"
        />
      </Card>

      {capabilities ? (
        <Card testID="scanner-test-readings">
          <AppText variant="subtitle" accessibilityRole="header">
            {t.readingsTitle}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t.readingsHint}
          </AppText>
          {TEST_READINGS.map((id) => {
            const ok = capabilities.supportedRequests.includes(id);
            return (
              <View key={id} style={styles.reading} testID={`scanner-test-reading-${id}`}>
                <AppText style={styles.flex}>{t.requests[id]}</AppText>
                <StatusBadge
                  tone={ok ? 'ok' : 'neutral'}
                  label={ok ? t.supported : t.notSupported}
                />
              </View>
            );
          })}
          <Button
            label={t.runCheck}
            variant="secondary"
            icon="speedometer-outline"
            {...(state.diagnostic.status === 'RUNNING' ? { disabled: true } : {})}
            onPress={() => {
              service.runDiagnostic();
              router.push('/diagnostico');
            }}
            testID="scanner-test-run-check"
          />
          <AppText variant="caption" color={colors.textSecondary}>
            {t.runCheckHint}
          </AppText>
        </Card>
      ) : null}

      <Card testID="scanner-test-conversation">
        <AppText variant="subtitle" accessibilityRole="header">
          {t.conversationTitle}
        </AppText>
        <AppText color={colors.textSecondary}>{t.conversationBody}</AppText>
        {state.origin !== 'REAL' ? <AppText variant="caption">{t.simulatedNote}</AppText> : null}
        {summary ? (
          summaryLines(summary).map((l, i) => (
            <AppText key={i} testID="scanner-test-summary-line">
              {l}
            </AppText>
          ))
        ) : (
          <AppText testID="scanner-test-empty">{t.conversationEmpty}</AppText>
        )}
        {notice ? (
          <AppText accessibilityRole="alert" testID="scanner-test-notice">
            {notice}
          </AppText>
        ) : null}
        {trace ? (
          <Button
            label={busy ? t.sharing : t.share}
            icon="share-outline"
            disabled={busy}
            onPress={() => void share()}
            testID="scanner-test-share"
          />
        ) : null}
      </Card>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText color={colors.textSecondary} style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" style={styles.value}>
        {value}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  reading: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  flex: { flex: 1, minWidth: 140 },
  value: { flexShrink: 1 },
  probeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
}));
