import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { copy } from '@/copy/pt-BR';
import { AppText, Button } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { DEFAULT_LAYOUT_KEY } from '@/features/live/liveLayout';
import { useGoBack } from '@/features/shared/navigation';
import { hasNativeModule } from '@/native/optionalModules';
import { useAlertRules } from '@/obd/alertRules';
import { liveAlerts } from '@/obd/liveAlerts';
import { useObd } from '@/obd/ObdProvider';
import { useLiveWhileFocused } from '@/obd/useLiveWhileFocused';
import { useVehicle } from '@/vehicle/vehicle';

import { alertTitle } from './liveAlertText';

const KEEP_AWAKE_TAG = 'carcheck-hud';

/** Tela acesa enquanto o HUD está aberto (módulo opcional: build antigo segue sem). */
function useKeepAwake(): void {
  useEffect(() => {
    if (!hasNativeModule('ExpoKeepAwake')) return undefined;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const keepAwake = require('expo-keep-awake') as typeof import('expo-keep-awake');
    keepAwake.activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      keepAwake.deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, []);
}

/**
 * Modo HUD: fundo preto e números grandes espelhados, para o reflexo no para-brisa ler direito.
 * Segue a regra do Ao vivo: com o carro andando só a velocidade é lida; rpm e temperatura
 * aparecem com o carro parado. Valor ausente vira "—", nunca zero.
 */
export function HudScreen() {
  const goBack = useGoBack();
  const { state, service } = useObd();
  const { statusPalette } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const vehicle = useVehicle();
  const rules = useAlertRules(vehicle?.id ?? DEFAULT_LAYOUT_KEY);
  const [mirrored, setMirrored] = useState(true);
  const [controls, setControls] = useState(true);
  const connected = state.connection.step === 'READY';

  useLiveWhileFocused(service, connected);
  useKeepAwake();

  // Opções somem sozinhas depois de alguns segundos: no vidro só ficam os números.
  useEffect(() => {
    if (!controls) return undefined;
    const t = setTimeout(() => setControls(false), 6000);
    return () => clearTimeout(t);
  }, [controls, mirrored]);

  const live = state.live;
  const running = live.status === 'RUNNING';
  const moving = live.status === 'PAUSED_MOVING';
  const snapshot = running || moving ? live.snapshot : null;
  const ok = (key: 'VEHICLE_SPEED' | 'ENGINE_RPM' | 'COOLANT_TEMP') => {
    const r = snapshot?.readings[key];
    return r?.status === 'OK' ? r.value : null;
  };
  const speed = ok('VEHICLE_SPEED');
  // Andando, rpm e temperatura não são lidos: mostrar o último valor enganaria.
  const rpm = running ? ok('ENGINE_RPM') : null;
  const coolant = running ? ok('COOLANT_TEMP') : null;
  const alerts = running ? liveAlerts(snapshot, rules) : [];
  const alert = alerts[0];

  const status = !connected
    ? copy.hud.notConnected
    : moving
      ? copy.hud.enginePaused
      : !running
        ? copy.hud.offHint
        : null;

  return (
    <View style={styles.root} testID="hud-screen">
      <StatusBar hidden />
      <Pressable
        style={styles.flex}
        onPress={() => setControls(true)}
        accessibilityRole="button"
        accessibilityLabel={copy.hud.tapHint}
        testID="hud-surface"
      >
        <View
          style={[styles.content, mirrored && styles.mirrored]}
          testID={mirrored ? 'hud-mirrored' : 'hud-normal'}
        >
          <Text style={styles.speed} testID="hud-speed" numberOfLines={1} adjustsFontSizeToFit>
            {speed !== null ? Math.round(speed) : '—'}
          </Text>
          <Text style={styles.unit}>{speed !== null ? copy.hud.speed : copy.hud.noSpeed}</Text>
          <View style={styles.row}>
            <View style={styles.cell}>
              <Text style={styles.small} testID="hud-rpm">
                {rpm !== null ? Math.round(rpm) : '—'}
              </Text>
              <Text style={styles.unit}>{copy.hud.rpm}</Text>
            </View>
            <View style={styles.cell}>
              <Text
                style={[styles.small, alert && { color: statusPalette[alert.tone].foreground }]}
                testID="hud-coolant"
              >
                {coolant !== null ? Math.round(coolant) : '—'}
              </Text>
              <Text style={styles.unit}>{copy.hud.coolant}</Text>
            </View>
          </View>
          {alert ? (
            <Text
              style={[styles.alert, { color: statusPalette[alert.tone].foreground }]}
              accessibilityRole="alert"
              testID="hud-alert"
            >
              {alertTitle(alert)}
            </Text>
          ) : status ? (
            <Text style={styles.status} testID="hud-status">
              {status}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {controls ? (
        <View
          style={[styles.controls, { paddingBottom: insets.bottom + spacing.md }]}
          testID="hud-controls"
        >
          <AppText variant="caption" color="#94A3B8">
            {copy.hud.setup}
          </AppText>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button
                label={mirrored ? copy.hud.mirrorOn : copy.hud.mirrorOff}
                variant="secondary"
                onPress={() => setMirrored((m) => !m)}
                testID="hud-mirror"
              />
            </View>
            <View style={styles.flex}>
              <Button label={copy.hud.exit} onPress={goBack} testID="hud-exit" />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

// Cores fixas: o HUD é sempre preto com números claros, nos dois temas (reflexo no vidro).
const HUD_TEXT = '#F6F7FC';
const HUD_DIM = '#94A3B8';

const useStyles = makeStyles(() => ({
  root: { flex: 1, backgroundColor: '#000000' },
  flex: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  mirrored: { transform: [{ scaleX: -1 }] },
  speed: {
    color: HUD_TEXT,
    fontSize: 160,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  unit: { color: HUD_DIM, fontSize: 20, textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.xl },
  cell: { alignItems: 'center', minWidth: 110 },
  small: { color: HUD_TEXT, fontSize: 56, fontWeight: '700', fontVariant: ['tabular-nums'] },
  alert: { fontSize: 24, fontWeight: '700', textAlign: 'center', marginTop: spacing.xl },
  status: { color: HUD_DIM, fontSize: 18, textAlign: 'center', marginTop: spacing.xl },
  controls: {
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: '#121827',
  },
  buttons: { flexDirection: 'row', gap: spacing.sm },
}));
