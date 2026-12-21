import Ionicons from '@expo/vector-icons/Ionicons';
import type { ConnectionState } from '@carcheck/obd-core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  IconBadge,
  ErrorState,
  ProgressBar,
  Screen,
  StatusPill,
  StepList,
  type StepItem,
} from '@/design-system/components';
import { radius, spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useObd } from '@/obd/ObdProvider';
import { preferences } from '@/preferences/preferences';

import { connectionErrorAction } from '../shared/connectionError';
import { useGoBack } from '../shared/navigation';

type Phase = 'instructions' | 'permission' | 'flow';

const STEP_ORDER = [
  'DEVICE_FOUND',
  'LINK_CONNECTED',
  'ADAPTER_RESPONDING',
  'ECU_RESPONDING',
  'READY',
];
const STEP_LABELS = [
  copy.connection.steps.found,
  copy.connection.steps.bluetooth,
  copy.connection.steps.adapter,
  copy.connection.steps.ecu,
  copy.connection.steps.ready,
];

/** Último scanner que chegou a ficar pronto. Só id e nome do aparelho, nada pessoal. */
export function lastScannerId(): string | null {
  try {
    const saved = preferences().get('scanner.last');
    return saved ? ((JSON.parse(saved) as { id?: string }).id ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Nomes comuns de scanners OBD2 (ELM327 e marcas conhecidas). Só ordena a lista: qualquer
 * aparelho continua podendo ser escolhido, e nada é conectado sem o toque da pessoa.
 */
const SCANNER_NAME =
  /obd|elm\s?327|\belm\b|v-?link|vgate|icar|konnwei|veepeak|obdlink|kiwi|thinkcar|carista|\bscan/i;

export function looksLikeScanner(name: string): boolean {
  return SCANNER_NAME.test(name);
}

/**
 * Separa os prováveis scanners dos outros aparelhos pareados (fones, controles, relógios).
 * Sem nenhum provável scanner, todos ficam numa lista só.
 */
export function splitDevices<T extends { id: string; name: string }>(
  devices: readonly T[],
  lastId: string | null,
): { scanners: T[]; others: T[] } {
  const ordered = orderDevices(devices, lastId);
  const scanners = ordered.filter((d) => d.id === lastId || looksLikeScanner(d.name));
  if (scanners.length === 0) return { scanners: ordered, others: [] };
  return { scanners, others: ordered.filter((d) => !scanners.includes(d)) };
}

/** O último scanner usado vem primeiro; a ordem dos outros não muda. */
export function orderDevices<T extends { id: string }>(
  devices: readonly T[],
  lastId: string | null,
): T[] {
  const last = devices.find((d) => d.id === lastId);
  return last ? [last, ...devices.filter((d) => d !== last)] : [...devices];
}

/**
 * Etapas mostradas em ordem; nenhuma é marcada como concluída antes de acontecer.
 * Ex.: em ADAPTER_RESPONDING, "Scanner respondendo" está concluída e "Central do carro" em andamento.
 */
export function stepsFor(connection: ConnectionState): StepItem[] {
  const reached = STEP_ORDER.indexOf(connection.step);
  const ready = connection.step === 'READY';
  return STEP_LABELS.map((label, index) => ({
    label,
    state: index <= reached ? 'done' : index === reached + 1 && !ready ? 'current' : 'pending',
  }));
}

export function ConnectionScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const { state, service } = useObd();
  const { destino, compra, candidato } = useLocalSearchParams<{
    destino?: string;
    compra?: string;
    candidato?: string;
  }>();
  const fromTest = destino === 'teste';
  const { connection } = state;
  const [phase, setPhase] = useState<Phase>(connection.step === 'IDLE' ? 'instructions' : 'flow');
  const [connecting, setConnecting] = useState(false);

  const cancel = () => {
    service.cancel();
    goBack();
  };

  const goHome = () => router.replace('/');

  useEffect(() => {
    if (connection.step === 'READY') {
      const { id, name } = connection.device;
      preferences().set('scanner.last', JSON.stringify({ id, name }));
    }
  }, [connection]);

  let body: React.ReactNode;
  let footer: React.ReactNode = null;

  if (phase === 'instructions') {
    body = (
      <Card glow>
        <View style={styles.illustration}>
          <IconBadge name="bluetooth" size={96} />
        </View>
        <AppText>
          {state.origin === 'REAL'
            ? state.mode === 'LIVE'
              ? copy.safety.experimental
              : copy.safety.physicalBlocked
            : copy.connection.instructionsIntro}
        </AppText>
        {state.origin !== 'REAL'
          ? copy.connection.instructions.map((line, index) => (
              <View key={line} style={styles.instruction}>
                <AppText variant="bodyStrong" color={colors.accent}>{`${index + 1}.`}</AppText>
                <AppText style={styles.flex}>{line}</AppText>
              </View>
            ))
          : null}
      </Card>
    );
    footer = (
      <Button label={copy.connection.instructionsDone} onPress={() => setPhase('permission')} />
    );
  } else if (phase === 'permission') {
    body = (
      <Card glow>
        <View style={styles.illustration}>
          <IconBadge name="shield-checkmark-outline" size={96} />
        </View>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.connection.permissionTitle}
        </AppText>
        <AppText color={colors.textSecondary}>
          {state.origin === 'REAL'
            ? state.mode === 'LIVE'
              ? copy.safety.experimental
              : copy.safety.physicalBlocked
            : copy.connection.permissionBody}
        </AppText>
      </Card>
    );
    footer = (
      <Button
        label={
          state.mode === 'LIVE' ? copy.safety.experimentalConsent : copy.connection.permissionAction
        }
        onPress={() => {
          setPhase('flow');
          setConnecting(false);
          service.startScan(state.mode === 'LIVE');
        }}
      />
    );
  } else if (connection.step === 'ERROR') {
    body = (
      <ErrorState
        situation={connection.code}
        onAction={() => {
          setConnecting(false);
          connectionErrorAction(connection.code, service, goHome)();
        }}
        secondary={{ label: copy.common.backHome, onPress: goHome }}
      />
    );
  } else if (connection.step === 'IDLE' || connection.step === 'SCANNING') {
    body = (
      <Card>
        <View style={styles.scanning} accessible accessibilityLabel={copy.connection.scanning}>
          <ActivityIndicator color={colors.accent} size="large" />
          <AppText variant="bodyStrong" style={styles.flex}>
            {copy.connection.scanning}
          </AppText>
        </View>
      </Card>
    );
    footer = <Button label={copy.common.cancel} variant="secondary" onPress={cancel} />;
  } else if (connection.step === 'DEVICE_FOUND' && !connecting) {
    const lastId = lastScannerId();
    const groups = splitDevices(connection.devices, lastId);
    const deviceButton = (device: { id: string; name: string }, variant: 'secondary' | 'ghost') => (
      <DeviceRow
        key={device.id}
        name={device.name}
        isLast={device.id === lastId}
        likely={variant === 'secondary'}
        onPress={() => {
          setConnecting(true);
          service.connect(device.id);
        }}
      />
    );
    body = (
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.connection.devicesTitle}
        </AppText>
        <AppText color={colors.textSecondary}>{copy.connection.devicesHint}</AppText>
        <View style={styles.devices}>
          {groups.scanners.map((device) => deviceButton(device, 'secondary'))}
        </View>
        {groups.others.length > 0 ? (
          <View style={styles.devices} testID="other-devices">
            <AppText variant="label" color={colors.textSecondary} accessibilityRole="header">
              {copy.connection.otherDevices}
            </AppText>
            {groups.others.map((device) => deviceButton(device, 'ghost'))}
          </View>
        ) : null}
      </Card>
    );
    footer = <Button label={copy.common.cancel} variant="ghost" onPress={cancel} />;
  } else {
    const ready = connection.step === 'READY';
    const steps = stepsFor(connection);
    const done = steps.filter((st) => st.state === 'done').length;
    const device = 'device' in connection ? connection.device : null;
    body = (
      <>
        {device ? (
          <Card>
            <View style={styles.deviceHead}>
              <IconBadge name="bluetooth" size={48} />
              <View style={styles.flex}>
                <AppText variant="subtitle" numberOfLines={1}>
                  {device.name}
                </AppText>
                <StatusPill
                  tone={ready ? 'ok' : 'info'}
                  label={ready ? copy.home.connected : copy.connection.progressTitle}
                />
              </View>
            </View>
          </Card>
        ) : null}
        <AppText variant="subtitle" accessibilityRole="header">
          {ready ? copy.connection.readyTitle : copy.connection.inProgress}
        </AppText>
        {ready ? <AppText color={colors.textSecondary}>{copy.connection.readyBody}</AppText> : null}
        <Card>
          <StepList steps={steps} />
        </Card>
        <Card testID="connection-progress">
          <ProgressBar
            done={done}
            total={steps.length}
            label={`${copy.connection.progressLabel}: ${copy.connection.progressCount(done, steps.length)}`}
          />
        </Card>
        {!ready ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {copy.connection.progressTip}
          </AppText>
        ) : null}
      </>
    );
    footer = ready ? (
      <View style={styles.devices}>
        {fromTest ? (
          <Button
            label={copy.scannerTest.backToTest}
            icon="clipboard-outline"
            onPress={() => router.dismissTo('/teste-scanner')}
            testID="connection-back-to-test"
          />
        ) : null}
        <Button
          label={copy.connection.startCheck}
          {...(fromTest ? { variant: 'secondary' as const } : {})}
          onPress={() => {
            const requestedAt = compra ? Number(compra) : undefined;
            const inspection = state.purchaseInspection;
            if (inspection) {
              if (requestedAt !== inspection.requestAt || candidato !== inspection.candidateId) {
                router.replace('/comprar');
                return;
              }
              service.runDiagnostic(inspection.requestAt, inspection.candidateId);
            } else {
              if (compra) {
                router.replace('/comprar');
                return;
              }
              service.runDiagnostic();
            }
            router.replace('/diagnostico');
          }}
        />
        {state.purchaseInspection ? (
          <Button
            label={copy.purchase.endInspection}
            variant="secondary"
            onPress={() => {
              service.disconnect();
              router.replace('/comprar');
            }}
          />
        ) : (
          <Button
            label={copy.live.open}
            variant="secondary"
            onPress={() => router.push('/ao-vivo')}
          />
        )}
      </View>
    ) : (
      <Button label={copy.connection.cancelConnection} variant="secondary" onPress={cancel} />
    );
  }

  return (
    <Screen
      title={copy.connection.title}
      origin={state.origin}
      onBack={goBack}
      footer={
        footer ? (
          <View style={styles.devices}>
            {footer}
            <AppText variant="caption" color={colors.textSecondary} style={styles.center}>
              {copy.connection.parkedOnly}
            </AppText>
          </View>
        ) : null
      }
      testID="connection-screen"
    >
      {body}
    </Screen>
  );
}

/** Aparelho da lista: provável scanner em destaque; outros pareados mais discretos. */
function DeviceRow({
  name,
  isLast,
  likely,
  onPress,
}: {
  name: string;
  isLast: boolean;
  likely: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const label = isLast ? copy.connection.lastUsed(name) : name;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={copy.connection.connectTo(name)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.deviceRow,
        !likely && styles.deviceOther,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <IconBadge
        name={likely ? 'bluetooth' : 'phone-portrait-outline'}
        size={40}
        {...(likely ? {} : { color: colors.textSecondary, background: colors.surfaceMuted })}
      />
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {name}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {isLast
            ? copy.connection.lastUsedShort
            : likely
              ? copy.connection.likelyScanner
              : copy.connection.otherDevice}
        </AppText>
      </View>
      {/* Sem selo "Encontrado" aqui: a legenda já diz e o selo cortava o nome em telas estreitas. */}
      <Ionicons
        name="chevron-forward"
        size={20}
        color={colors.textSecondary}
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  deviceRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  deviceOther: { backgroundColor: 'transparent' },
  deviceHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  illustration: { alignItems: 'center', paddingVertical: spacing.sm },
  instruction: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  scanning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  devices: { gap: spacing.sm },
  center: { textAlign: 'center' },
}));
