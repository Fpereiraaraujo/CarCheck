import type { ConnectionState } from '@carcheck/obd-core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  IconBadge,
  ErrorState,
  Screen,
  StepList,
  type StepItem,
} from '@/design-system/components';
import { spacing } from '@/design-system/tokens';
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
  const { destino } = useLocalSearchParams<{ destino?: string }>();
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
        <AppText>{copy.connection.instructionsIntro}</AppText>
        {copy.connection.instructions.map((line, index) => (
          <View key={line} style={styles.instruction}>
            <AppText variant="bodyStrong" color={colors.accent}>{`${index + 1}.`}</AppText>
            <AppText style={styles.flex}>{line}</AppText>
          </View>
        ))}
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
        <AppText color={colors.textSecondary}>{copy.connection.permissionBody}</AppText>
      </Card>
    );
    footer = (
      <Button
        label={copy.connection.permissionAction}
        onPress={() => {
          setPhase('flow');
          setConnecting(false);
          service.startScan();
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
    body = (
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.connection.devicesTitle}
        </AppText>
        <AppText color={colors.textSecondary}>{copy.connection.devicesHint}</AppText>
        <View style={styles.devices}>
          {orderDevices(connection.devices, lastScannerId()).map((device, index) => (
            <Button
              key={device.id}
              label={
                index === 0 && device.id === lastScannerId()
                  ? copy.connection.lastUsed(device.name)
                  : device.name
              }
              variant="secondary"
              accessibilityHint={copy.connection.connectTo(device.name)}
              onPress={() => {
                setConnecting(true);
                service.connect(device.id);
              }}
            />
          ))}
        </View>
      </Card>
    );
    footer = <Button label={copy.common.cancel} variant="ghost" onPress={cancel} />;
  } else {
    const ready = connection.step === 'READY';
    body = (
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {ready ? copy.connection.readyTitle : copy.connection.progressTitle}
        </AppText>
        {ready ? <AppText color={colors.textSecondary}>{copy.connection.readyBody}</AppText> : null}
        <StepList steps={stepsFor(connection)} />
      </Card>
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
            service.runDiagnostic();
            router.replace('/diagnostico');
          }}
        />
        <Button
          label={copy.live.open}
          variant="secondary"
          onPress={() => router.push('/ao-vivo')}
        />
      </View>
    ) : (
      <Button label={copy.common.cancel} variant="secondary" onPress={cancel} />
    );
  }

  return (
    <Screen
      title={copy.connection.title}
      origin={state.origin}
      onBack={goBack}
      footer={footer}
      testID="connection-screen"
    >
      {body}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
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
}));
