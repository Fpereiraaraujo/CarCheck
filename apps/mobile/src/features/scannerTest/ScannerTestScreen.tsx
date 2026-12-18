import { summarizeTrace, type ProbeOutcome, type ProbeReply } from '@carcheck/obd-core';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, BulletList, Button, Card, Screen, StatusBadge } from '@/design-system/components';
import { nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useObd } from '@/obd/ObdProvider';

import { useGoBack } from '../shared/navigation';
import { buildConversationText, summaryLines, TEST_READINGS } from './conversationReport';
import { shareConversation } from './shareConversation';

const t = copy.scannerTest;

/** O que mostrar de um módulo: resposta com dados vence recusa, que vence silêncio. */
function bestReply(a: ProbeReply, b: ProbeReply): ProbeReply {
  const rank = { DATA: 0, NEGATIVE: 1, ERROR: 2, NO_DATA: 3 } as const;
  return rank[a.kind] <= rank[b.kind] ? a : b;
}

/** Nome do arquivo com a data e a hora de agora (fora do componente: não é cálculo de tela). */
function fileName(): string {
  const d = new Date(nowMs());
  const pad = (n: number) => String(n).padStart(2, '0');
  return `carcheck-gravacao-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.txt`;
}

/** Primeiro teste com o scanner: o que o adaptador e o carro respondem + gravação. */
export function ScannerTestScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const { state, service } = useObd();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [probe, setProbe] = useState<ProbeOutcome | null>(null);

  const runProbe = async () => {
    setProbing(true);
    setProbe(null);
    const out = await service.probeModules();
    setProbe(out);
    setProbing(false);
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
    <Screen title={t.title} origin={state.origin} onBack={goBack} testID="scanner-test-screen">
      <AppText color={colors.textSecondary}>{t.intro}</AppText>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {t.safetyTitle}
        </AppText>
        <BulletList items={t.safety} />
      </Card>

      {ready ? (
        <Card testID="probe-card">
          <AppText variant="subtitle" accessibilityRole="header">
            {copy.probe.title}
          </AppText>
          <AppText color={colors.textSecondary}>{copy.probe.intro}</AppText>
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
          (probe.status === 'CONNECTION_LOST' || !probe.restored) ? (
            <AppText>{copy.probe.restoreFailed}</AppText>
          ) : null}
          <Button
            label={probing ? copy.probe.running : copy.probe.action}
            variant="secondary"
            disabled={probing}
            onPress={() => void runProbe()}
            testID="probe-run"
          />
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
        <Button
          label={busy ? t.sharing : t.share}
          icon="share-outline"
          disabled={!trace || busy}
          onPress={() => void share()}
          testID="scanner-test-share"
        />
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

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  reading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, minWidth: 140 },
  value: { flexShrink: 1 },
  probeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
}));
