import type { ClearOutcome, DiagnosticResult, FreezeFrameOutcome } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  BulletList,
  Button,
  Card,
  Screen,
  SectionTitle,
  StatusBadge,
} from '@/design-system/components';
import { radius, spacing, type StatusTone } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { recordClear, type ClearedFreezeFrame } from '@/dtcClear/clearLog';
import { useObd } from '@/obd/ObdProvider';
import { canMoveWithEngineOff } from '@/vehicle/powertrain';
import { recordFreeze } from '@/history/freezeLog';
import { getGarage, useVehicle } from '@/vehicle/vehicle';

import { FreezeFrameValues } from '../shared/FreezeFrameValues';
import { useGoBack } from '../shared/navigation';

/** O que o modo 04 apaga: guardados e pendentes. Permanentes só a central apaga. */
export function clearableCodes(result: DiagnosticResult) {
  const clearable = result.dtcs.filter(
    (d) => d.states.includes('STORED') || d.states.includes('PENDING'),
  );
  const permanentOnly = result.dtcs.filter(
    (d) => d.states.includes('PERMANENT') && !clearable.includes(d),
  );
  const milOn = result.mil.status === 'OK' && result.mil.value.on;
  return { clearable, permanentOnly, milOn };
}

const OUTCOME_TONE: Record<ClearOutcome['status'], StatusTone> = {
  CLEARED: 'ok',
  ENGINE_RUNNING: 'attention',
  MOVING: 'attention',
  CHARGING: 'attention',
  ENGINE_STATE_UNKNOWN: 'attention',
  REFUSED: 'attention',
  NO_REPLY: 'attention',
  CANCELLED: 'neutral',
  CONNECTION_LOST: 'serious',
};

function CheckRow({
  label,
  checked,
  onToggle,
  testID,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.check, pressed && styles.pressed]}
    >
      <Ionicons
        name={checked ? 'checkbox' : 'square-outline'}
        size={24}
        color={checked ? colors.accent : colors.textSecondary}
        importantForAccessibility="no"
      />
      <AppText style={styles.flex}>{label}</AppText>
    </Pressable>
  );
}

/**
 * Apagar a luz da injeção (modo 04, ADR 0011). Proteções: só com a verificação desta conexão
 * (a pessoa vê o que vai sumir), duas marcações, uma confirmação e as conferências do núcleo
 * (motor desligado e carro parado). Cada apagar fica registrado neste celular.
 */
export function ClearCodesScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const confirm = useConfirmDestructive();
  const car = useVehicle();
  const { state, service } = useObd();
  const [ignition, setIgnition] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [freezeRead, setFreezeRead] = useState<FreezeFrameOutcome | null>(null);
  const [freezeBusy, setFreezeBusy] = useState(false);
  /** Por que a foto não veio (sem resposta não é o mesmo que "não há foto"). */
  const [freezeProblem, setFreezeProblem] = useState<string | null>(null);
  const freeze = useRef<ClearedFreezeFrame | null>(null);
  const c = copy.clearCodes;
  const result = state.lastResult;
  const ready = state.connection.step === 'READY';
  const run = state.clear;

  // Registra o apagar confirmado (uma vez por horário) com os códigos que a pessoa viu.
  const cleared = run.status === 'DONE' && run.outcome.status === 'CLEARED' ? run.outcome : null;
  useEffect(() => {
    if (!cleared) return;
    recordClear({
      at: cleared.at,
      origin: cleared.origin,
      codes: result ? clearableCodes(result).clearable.map((d) => d.code) : [],
      carId: result?.context ? result.context.vehicleId : getGarage().activeId,
      ...(freeze.current ? { freeze: freeze.current } : {}),
    });
  }, [cleared, result]);

  // Apagar some com a foto da falha na central. Lida só no toque (ADR 0013), antes de apagar.
  const hasStored = result?.dtcs.some((d) => d.states.includes('STORED')) ?? false;
  const keepFreeze = async () => {
    setFreezeBusy(true);
    const out = await service.readFreezeFrame().catch(() => null);
    freeze.current = out?.status === 'DONE' ? { dtc: out.dtc, values: out.values } : null;
    if (out?.status === 'DONE' && result) recordFreeze(result, out);
    setFreezeRead(out);
    const t = copy.centralTests;
    setFreezeProblem(
      out === null
        ? t.busy
        : out.status === 'CONNECTION_LOST'
          ? t.connectionLost
          : out.status === 'CANCELLED'
            ? t.cancelled
            : out.status === 'NONE'
              ? t.freeze.none
              : out.status === 'UNSUPPORTED'
                ? t.freeze.unsupported
                : null,
    );
    setFreezeBusy(false);
  };

  // Ao sair da tela, o próximo acesso começa do zero.
  useEffect(() => () => service.resetClear(), [service]);

  if (state.purchaseInspection || state.lastResult?.context?.purchaseRequestAt != null) {
    return (
      <Screen title={c.title} onBack={goBack} origin={state.origin} testID="clear-screen">
        <Card>
          <AppText>{copy.purchase.inspectionAlert}</AppText>
          <Button label={copy.purchase.backToReport} onPress={() => router.replace('/comprar')} />
        </Card>
      </Screen>
    );
  }

  const checkAgain = () => {
    service.resetClear();
    if (ready) {
      service.runDiagnostic();
      router.replace('/diagnostico');
    } else router.replace('/conexao');
  };

  if (run.status === 'RUNNING') {
    return (
      <Screen title={c.title} origin={state.origin} testID="clear-screen">
        <Card testID="clear-running">
          <ActivityIndicator color={colors.accent} />
          <AppText variant="subtitle" accessibilityRole="header" style={styles.center}>
            {c.running}
          </AppText>
          <AppText color={colors.textSecondary} style={styles.center}>
            {c.runningHint}
          </AppText>
        </Card>
      </Screen>
    );
  }

  if (run.status === 'DONE') {
    const o = run.outcome;
    const text = c.outcomes[o.status];
    const tone = OUTCOME_TONE[o.status];
    const done = o.status === 'CLEARED' || o.status === 'NO_REPLY';
    return (
      <Screen
        title={c.title}
        origin={state.origin}
        testID="clear-screen"
        footer={
          <View style={styles.footer}>
            {done || o.status === 'CONNECTION_LOST' ? (
              <Button label={c.checkAgain} onPress={checkAgain} testID="clear-check-again" />
            ) : (
              <Button
                label={c.tryAgain}
                onPress={() => service.resetClear()}
                testID="clear-try-again"
              />
            )}
            <Button label={c.back} variant="ghost" onPress={goBack} />
          </View>
        }
      >
        <View
          style={[
            styles.outcome,
            {
              borderColor: statusPalette[tone].foreground,
              backgroundColor: statusPalette[tone].background,
            },
          ]}
          testID={`clear-outcome-${o.status}`}
        >
          <Ionicons
            name={statusPalette[tone].icon}
            size={32}
            color={statusPalette[tone].foreground}
            importantForAccessibility="no"
          />
          <AppText variant="subtitle" accessibilityRole="header">
            {text.title}
          </AppText>
          <AppText>{text.body}</AppText>
        </View>
      </Screen>
    );
  }

  // Só com a verificação desta conexão e do carro em uso (ADR 0011): depois de reconectar ou trocar
  // de carro, os códigos na tela podem não ser os que seriam apagados.
  const checkedCar = result?.context ? result.context.vehicleId : (car?.id ?? null);
  if (!result || !ready || !state.checkedNow || checkedCar !== (car?.id ?? null)) {
    return (
      <Screen title={c.title} origin={state.origin} onBack={goBack} testID="clear-screen">
        <Card testID="clear-need-check">
          <AppText variant="subtitle" accessibilityRole="header">
            {c.needCheckTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{c.needCheckBody}</AppText>
          <Button label={c.needCheckAction} onPress={checkAgain} />
        </Card>
      </Screen>
    );
  }

  // Rotação 0 não prova que um híbrido está desligado (ADR 0026).
  if (canMoveWithEngineOff(car)) {
    return (
      <Screen title={c.title} origin={state.origin} onBack={goBack} testID="clear-screen">
        <Card testID="clear-hybrid">
          <AppText variant="subtitle" accessibilityRole="header">
            {c.hybridTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{c.hybridBody}</AppText>
          <Button
            label={c.hybridAction}
            variant="secondary"
            onPress={() => router.push('/garagem')}
          />
        </Card>
      </Screen>
    );
  }

  const { clearable, permanentOnly, milOn } = clearableCodes(result);
  if (clearable.length === 0 && !milOn) {
    return (
      <Screen title={c.title} origin={state.origin} onBack={goBack} testID="clear-screen">
        <Card testID="clear-nothing">
          <AppText variant="subtitle" accessibilityRole="header">
            {c.nothingTitle}
          </AppText>
          <AppText color={colors.textSecondary}>{c.nothingBody}</AppText>
          {permanentOnly.length ? (
            <AppText>{c.permanentNote(permanentOnly.map((d) => d.code).join(', '))}</AppText>
          ) : null}
        </Card>
        <OtherLights />
      </Screen>
    );
  }

  const canClear = ignition && understood;
  return (
    <Screen
      title={c.title}
      origin={state.origin}
      onBack={goBack}
      testID="clear-screen"
      footer={
        <Button
          label={c.action}
          variant="danger"
          icon="trash-outline"
          disabled={!canClear}
          testID="clear-action"
          onPress={() => confirm(c.confirmTitle, c.confirmBody, () => service.clearTroubleCodes())}
        />
      }
    >
      <Card testID="clear-codes">
        <SectionTitle icon="warning-outline">{c.codesTitle}</SectionTitle>
        {clearable.map((d) => (
          <View key={`${d.ecu ?? '-'}:${d.code}`} style={styles.code}>
            <AppText variant="bodyStrong">{d.code}</AppText>
            <AppText style={styles.meaning}>{copy.fault.explain(d.code)?.title ?? ''}</AppText>
            <StatusBadge
              tone={d.states.includes('STORED') ? 'attention' : 'info'}
              label={copy.dtcStates[d.states.includes('STORED') ? 'STORED' : 'PENDING'].label}
            />
          </View>
        ))}
        {permanentOnly.length ? (
          <AppText color={colors.textSecondary}>
            {c.permanentNote(permanentOnly.map((d) => d.code).join(', '))}
          </AppText>
        ) : null}
      </Card>
      {hasStored ? (
        <Card testID="clear-freeze">
          <SectionTitle icon="camera-outline">{copy.centralTests.freeze.title}</SectionTitle>
          <AppText color={colors.textSecondary}>
            {freezeRead?.status === 'DONE' ? c.freezeSaved : c.freezeOffer}
          </AppText>
          {freezeRead?.status === 'DONE' ? (
            <FreezeFrameValues dtc={freezeRead.dtc} values={freezeRead.values} />
          ) : (
            <>
              {freezeProblem ? <AppText accessibilityRole="alert">{freezeProblem}</AppText> : null}
              <Button
                label={freezeBusy ? c.freezeReading : c.freezeKeep}
                variant="secondary"
                disabled={freezeBusy}
                onPress={() => void keepFreeze()}
                testID="clear-freeze-keep"
              />
            </>
          )}
        </Card>
      ) : null}
      <Card>
        <SectionTitle icon="information-circle-outline">{c.beforeTitle}</SectionTitle>
        <BulletList items={c.before} />
      </Card>
      <Card>
        <CheckRow
          label={c.checkIgnition}
          checked={ignition}
          onToggle={() => setIgnition((v) => !v)}
          testID="clear-check-ignition"
        />
        <CheckRow
          label={c.checkUnderstand}
          checked={understood}
          onToggle={() => setUnderstood((v) => !v)}
          testID="clear-check-understand"
        />
      </Card>
      <OtherLights />
    </Screen>
  );
}

function OtherLights() {
  const { colors } = useTheme();
  return (
    <Card>
      <AppText variant="bodyStrong">{copy.clearCodes.otherLightsTitle}</AppText>
      <AppText color={colors.textSecondary}>{copy.clearCodes.otherLightsBody}</AppText>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flex: { flex: 1 },
  meaning: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  center: { textAlign: 'center' },
  footer: { gap: spacing.sm },
  pressed: { opacity: 0.7 },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: 48,
  },
  code: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  outcome: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
}));
