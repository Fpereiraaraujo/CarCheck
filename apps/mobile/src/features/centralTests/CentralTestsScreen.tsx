import {
  FREEZE_FRAME_PIDS,
  type FreezeFrameOutcome,
  type MonitorTestResult,
  type MonitorTestsOutcome,
} from '@carcheck/obd-core';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen, StatusBadge } from '@/design-system/components';
import { formatNumber, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useGoBack } from '@/features/shared/navigation';
import { useObd } from '@/obd/ObdProvider';
import { LIVE_UNITS } from '@/obd/sensorLog';

const c = copy.centralTests;

type Run<T> = { step: 'IDLE' } | { step: 'RUNNING' } | { step: 'DONE'; outcome: T | null };

/** Número do teste com até 3 casas, vírgula decimal. */
function num(v: number): string {
  const rounded = Math.round(v * 1000) / 1000;
  return String(rounded).replace('-', '\u2212').replace('.', ',');
}

function common(outcome: { status: string } | null): string | null {
  if (outcome === null) return c.busy;
  if (outcome.status === 'CONNECTION_LOST') return c.connectionLost;
  if (outcome.status === 'CANCELLED') return c.cancelled;
  return null;
}

function FreezeFrameView({ outcome }: { outcome: FreezeFrameOutcome | null }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const generic = common(outcome);
  if (generic || !outcome) return <AppText color={colors.textSecondary}>{generic}</AppText>;
  if (outcome.status === 'NONE') return <AppText testID="freeze-none">{c.freeze.none}</AppText>;
  if (outcome.status === 'UNSUPPORTED')
    return <AppText testID="freeze-unsupported">{c.freeze.unsupported}</AppText>;
  if (outcome.status !== 'DONE') return null;
  const rows = FREEZE_FRAME_PIDS.filter((p) => outcome.values[p] !== undefined);
  return (
    <View style={styles.list} testID="freeze-done">
      <AppText variant="bodyStrong">{c.freeze.dtc(outcome.dtc)}</AppText>
      {rows.length === 0 ? <AppText>{c.freeze.empty}</AppText> : null}
      {rows.map((pid) => {
        const unit = LIVE_UNITS[pid];
        const value = outcome.values[pid] ?? 0;
        const text = `${formatNumber(value, unit)} ${unitLabel(unit)}`.trim();
        return (
          <View
            key={pid}
            style={styles.row}
            accessible
            accessibilityLabel={`${copy.live.tiles[pid]}: ${text}`}
            testID={`freeze-${pid}`}
          >
            <AppText style={styles.flex}>{copy.live.tiles[pid]}</AppText>
            <AppText variant="bodyStrong">{text}</AppText>
          </View>
        );
      })}
      <AppText variant="caption" color={colors.textSecondary}>
        {c.freeze.missing}
      </AppText>
    </View>
  );
}

function TestRow({ test, index }: { test: MonitorTestResult; index: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = test.unit ? c.tests.units[test.unit] : '';
  const withUnit = (v: number) => `${num(v)}${unit ? ` ${unit}` : ''}`;
  const detail =
    test.value !== null && test.min !== null && test.max !== null
      ? c.tests.value(withUnit(test.value), num(test.min), withUnit(test.max))
      : c.tests.noNumber;
  const label = `${c.mid(test.mid)}${index > 0 ? ` · ${c.tests.test(index + 1)}` : ''}`;
  return (
    <View style={styles.test} testID={`test-${test.mid}-${test.tid}`}>
      <View style={styles.row}>
        <AppText variant="bodyStrong" style={styles.flex}>
          {label}
        </AppText>
        <StatusBadge
          tone={test.passed ? 'ok' : 'attention'}
          label={test.passed ? c.tests.passed : c.tests.failed}
        />
      </View>
      <AppText variant="caption" color={colors.textSecondary}>
        {detail}
      </AppText>
    </View>
  );
}

function MonitorTestsView({ outcome }: { outcome: MonitorTestsOutcome | null }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const generic = common(outcome);
  if (generic || !outcome) return <AppText color={colors.textSecondary}>{generic}</AppText>;
  switch (outcome.status) {
    case 'MOVING':
      return <AppText testID="tests-moving">{c.tests.moving(outcome.speedKmh)}</AppText>;
    case 'SPEED_UNKNOWN':
      return <AppText testID="tests-speed-unknown">{c.tests.speedUnknown}</AppText>;
    case 'NOT_CAN':
      return <AppText testID="tests-not-can">{c.tests.notCan}</AppText>;
    case 'UNSUPPORTED':
      return <AppText testID="tests-unsupported">{c.tests.unsupported}</AppText>;
    case 'DONE':
      break;
    default:
      return null;
  }
  const failed = outcome.tests.filter((t) => !t.passed).length;
  // Fora do limite primeiro; depois na ordem da central.
  const ordered = [...outcome.tests].sort((a, b) => Number(a.passed) - Number(b.passed));
  const indexOf = (t: MonitorTestResult) => outcome.tests.filter((x) => x.mid === t.mid).indexOf(t);
  return (
    <View style={styles.list} testID="tests-done">
      {outcome.tests.length === 0 ? (
        <AppText>{c.tests.none}</AppText>
      ) : (
        <AppText variant="bodyStrong" testID="tests-summary">
          {c.tests.summary(failed, outcome.tests.length)}
        </AppText>
      )}
      {ordered.map((t) => (
        <TestRow key={`${t.mid}-${t.tid}-${t.raw}`} test={t} index={indexOf(t)} />
      ))}
      {outcome.unreadable > 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {c.tests.unreadable(outcome.unreadable)}
        </AppText>
      ) : null}
      <AppText variant="caption" color={colors.textSecondary}>
        {c.tests.note}
      </AppText>
    </View>
  );
}

/** Foto da falha (modo 02) e testes da central (modo 06), ADR 0013. Só leitura. */
export function CentralTestsScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const { state, service } = useObd();
  const { colors } = useTheme();
  const styles = useStyles();
  const [more, setMore] = useState(false);
  const [freeze, setFreeze] = useState<Run<FreezeFrameOutcome>>({ step: 'IDLE' });
  const [tests, setTests] = useState<Run<MonitorTestsOutcome>>({ step: 'IDLE' });
  const connected = state.connection.step === 'READY';
  const busy = freeze.step === 'RUNNING' || tests.step === 'RUNNING';

  if (state.purchaseInspection) {
    return (
      <Screen origin={state.origin} onBack={goBack} testID="central-tests-screen">
        <Card>
          <AppText>{copy.purchase.inspectionAlert}</AppText>
          <Button label={copy.purchase.backToReport} onPress={() => router.push('/comprar')} />
        </Card>
      </Screen>
    );
  }

  const readFreeze = async () => {
    setFreeze({ step: 'RUNNING' });
    setFreeze({ step: 'DONE', outcome: await service.readFreezeFrame() });
  };
  const readTests = async () => {
    setTests({ step: 'RUNNING' });
    setTests({ step: 'DONE', outcome: await service.readMonitorTests() });
  };

  const loading = (
    <View style={styles.row}>
      <ActivityIndicator color={colors.accent} />
      <AppText color={colors.textSecondary}>{c.reading}</AppText>
    </View>
  );

  return (
    <Screen title={c.title} origin={state.origin} onBack={goBack} testID="central-tests-screen">
      <AppText color={colors.textSecondary}>{c.intro}</AppText>
      {!connected ? (
        <Card>
          <AppText>{c.notConnected}</AppText>
          <Button label={copy.live.connect} onPress={() => router.push('/conexao')} />
        </Card>
      ) : null}

      <Button
        label={more ? copy.purchase.collapse : copy.purchase.guide}
        variant="ghost"
        onPress={() => setMore(!more)}
      />
      <Card testID="freeze-card">
        <AppText variant="subtitle" accessibilityRole="header">
          {c.freeze.title}
        </AppText>
        {more ? <AppText color={colors.textSecondary}>{c.freeze.body}</AppText> : null}
        {freeze.step === 'RUNNING' ? loading : null}
        {freeze.step === 'DONE' ? <FreezeFrameView outcome={freeze.outcome} /> : null}
        <Button
          label={c.freeze.read}
          variant={freeze.step === 'DONE' ? 'secondary' : 'primary'}
          disabled={!connected || busy}
          onPress={readFreeze}
          testID="freeze-read"
        />
      </Card>

      <Card testID="tests-card">
        <AppText variant="subtitle" accessibilityRole="header">
          {c.tests.title}
        </AppText>
        {more ? <AppText color={colors.textSecondary}>{c.tests.body}</AppText> : null}
        {tests.step === 'RUNNING' ? loading : null}
        {tests.step === 'DONE' ? <MonitorTestsView outcome={tests.outcome} /> : null}
        <Button
          label={c.tests.read}
          variant={tests.step === 'DONE' ? 'secondary' : 'primary'}
          disabled={!connected || busy}
          onPress={readTests}
          testID="tests-read"
        />
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  test: { gap: 2 },
}));
