import { partsForDtc, XRAY_EXAMPLES, type PartId, type XrayView } from '@carcheck/car-xray';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useContext, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, SimulatedDataBanner } from '@/design-system/components';
import { readingParts } from '@/design-system/readingParts';
import { makeStyles, useTheme } from '@/design-system/theme';
import { ctaGradient, radius, spacing, touch } from '@/design-system/tokens';
import { useGoBack } from '@/features/shared/navigation';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useLiveWhileFocused } from '@/obd/useLiveWhileFocused';

import { useExample } from './useExample';
import { useScreenActive } from './useScreenActive';
import { XrayStage } from './XrayStage';
import {
  buildXrayState,
  exampleReadings,
  faultsFromCodes,
  xrayFaults,
  xrayReadings,
  type XrayReadings,
} from './xrayView';

const x = copy.xray;
const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

function Toggle({
  label,
  on,
  onPress,
  testID,
  wide = false,
}: {
  label: string;
  /** Largura do texto, para listas que rolam de lado. */
  wide?: boolean;
  on: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.toggle, wide && styles.toggleWide, on && styles.toggleOn]}
      testID={testID}
    >
      <AppText variant="label" color={on ? colors.background : colors.text} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Readings({ readings }: { readings: XrayReadings }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const cells = [
    { key: 'rpm', label: x.rpm, part: readingParts(readings.ENGINE_RPM, '') },
    { key: 'coolant', label: x.coolant, part: readingParts(readings.COOLANT_TEMP, '') },
    { key: 'volts', label: x.volts, part: readingParts(readings.CONTROL_MODULE_VOLTAGE, '') },
    { key: 'fuel', label: x.fuel, part: readingParts(readings.FUEL_LEVEL, '') },
  ];
  return (
    <View style={styles.readings}>
      {cells.map(({ key, label, part }) => (
        <View
          key={key}
          style={styles.cell}
          accessible
          accessibilityLabel={`${label}: ${part.value} ${part.unit}`}
          testID={`xray-${key}`}
        >
          <AppText
            variant="subtitle"
            color={part.available && !part.stale ? colors.text : colors.textSecondary}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {part.unit ? `${part.value} ${part.unit}` : part.value}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/**
 * Raio-X: o carro transparente em 3D com o motor girando na rotação lida, e as peças ligadas aos
 * códigos acesas. O desenho é ilustrativo; o código indica onde olhar, não o que trocar.
 */
export function XrayScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const insets = useContext(SafeAreaInsetsContext) ?? NO_INSETS;
  const goBack = useGoBack();
  const router = useRouter();
  const { codigo, verificacao } = useLocalSearchParams<{ codigo?: string; verificacao?: string }>();
  const { state, service } = useObd();
  const { entries } = useHistory();

  // Verificação antiga: só os códigos dela, sem misturar com o que o carro diz agora.
  const past = verificacao !== undefined;
  const result = past
    ? (entries.find((e) => e.id === verificacao)?.result ?? null)
    : state.lastResult;
  const connected = state.connection.step === 'READY';
  const active = useScreenActive();
  const { example, rpm, choose, setRevving } = useExample(active);
  useLiveWhileFocused(service, connected && !past && !example);

  const [part, setPart] = useState<PartId | null>(() =>
    codigo ? (partsForDtc(codigo)[0] ?? null) : null,
  );
  const [view, setView] = useState<XrayView>('car');
  const [exploded, setExploded] = useState(false);
  const [sound, setSound] = useState(false);

  const live = state.live;
  const paused =
    !past && !example && (live.status === 'PAUSED_MOVING' || live.status === 'PAUSED_NO_SPEED')
      ? live
      : null;
  const readings = example ? exampleReadings(example, rpm) : past ? {} : xrayReadings(live);
  const faults = example ? faultsFromCodes(example.code ? [example.code] : []) : xrayFaults(result);
  const hasRpm = readings.ENGINE_RPM?.status === 'OK';
  const scene = buildXrayState(faults, readings, {
    focus: part,
    view,
    exploded,
    sound: sound && !paused,
    paused: !active,
  });

  const show = (next: XrayView, explode = false) => {
    setPart(null);
    setView(next);
    setExploded(explode);
  };
  const pickExample = (id: Parameters<typeof choose>[0]) => {
    choose(id);
    const code = XRAY_EXAMPLES.find((e) => e.id === id)?.code;
    show('car');
    setPart(code ? (partsForDtc(code)[0] ?? null) : null);
  };
  const partCodes = part ? faults.codes.filter((c) => c.parts.includes(part)) : [];
  const openFault = (code: string) =>
    router.push({
      pathname: '/falha/[codigo]',
      params: past ? { codigo: code, verificacao } : { codigo: code },
    });

  let panel;
  if (paused) {
    const moving = paused.status === 'PAUSED_MOVING';
    panel = (
      <>
        <AppText variant="subtitle" accessibilityRole="alert">
          {moving ? copy.live.pausedTitle : copy.live.noSpeedTitle}
        </AppText>
        <AppText>{moving ? copy.live.pausedBody : copy.live.noSpeedBody}</AppText>
      </>
    );
  } else if (part) {
    panel = (
      <>
        <AppText variant="subtitle" accessibilityRole="header" testID="xray-part">
          {x.parts[part].name}
        </AppText>
        <AppText>{x.parts[part].role}</AppText>
        {partCodes.map(({ code }) => (
          <View key={code} style={styles.fault}>
            <AppText variant="bodyStrong" color={statusPalette.attention.foreground}>
              {x.points(code, copy.fault.explain(code)?.title ?? null)}
            </AppText>
            {example ? (
              <AppText>
                {x.usually((copy.fault.explain(code)?.causes ?? []).slice(0, 2).join('; '))}
              </AppText>
            ) : (
              <Button
                label={x.openFault(code)}
                variant="secondary"
                onPress={() => openFault(code)}
                testID={`xray-open-${code}`}
              />
            )}
          </View>
        ))}
        {partCodes.length ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {x.whereNote}
          </AppText>
        ) : null}
      </>
    );
  } else {
    panel = (
      <>
        <AppText variant="subtitle" accessibilityRole="header">
          {example && !example.code
            ? x.normalTitle
            : !result && !example
              ? x.noCheck
              : faults.parts.length
                ? x.pickFault
                : x.noFaultPart}
        </AppText>
        {faults.codes
          .filter((c) => c.parts.length > 0)
          .map(({ code, parts }) => (
            <Button
              key={code}
              label={x.showCode(code, x.parts[parts[0] as PartId].name)}
              variant="secondary"
              onPress={() => setPart(parts[0] ?? null)}
              testID={`xray-code-${code}`}
            />
          ))}
        {faults.unmapped.length ? (
          <AppText>{x.unmapped(faults.unmapped.join(', '))}</AppText>
        ) : null}
        <AppText color={colors.textSecondary}>{x.hint}</AppText>
        {example || past ? null : (
          <Button
            label={x.tryExamples}
            icon="flask-outline"
            variant="secondary"
            onPress={() => pickExample('misfire')}
            testID="xray-examples"
          />
        )}
      </>
    );
  }

  return (
    <View
      style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
      testID="xray-screen"
    >
      {example ? (
        <View
          style={[styles.exampleBanner, { backgroundColor: statusPalette.simulated.background }]}
          testID="xray-example-banner"
        >
          <AppText
            variant="caption"
            color={statusPalette.simulated.foreground}
            accessibilityRole="alert"
          >
            {x.exampleBanner}
          </AppText>
        </View>
      ) : (
        <SimulatedDataBanner origin={past ? (result?.origin ?? state.origin) : state.origin} />
      )}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.common.back}
          onPress={goBack}
          hitSlop={8}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <AppText variant="title" accessibilityRole="header" style={styles.title}>
          {x.title}
        </AppText>
        <View style={styles.back} />
      </View>
      <View style={styles.stage}>
        <XrayStage state={scene} onPart={setPart} />
        <View style={styles.motion} pointerEvents="none">
          <AppText variant="caption" color={colors.textSecondary} testID="xray-motion">
            {hasRpm && !example ? x.motionLive : x.motionIllustrative}
          </AppText>
        </View>
        <View style={styles.tools}>
          <Toggle
            label={x.car}
            on={view === 'car' && !part}
            onPress={() => show('car')}
            testID="xray-view-car"
          />
          <Toggle
            label={x.engine}
            on={view === 'engine' && !exploded && !part}
            onPress={() => show('engine')}
            testID="xray-view-engine"
          />
          <Toggle
            label={x.explode}
            on={exploded}
            onPress={() => show('engine', !exploded)}
            testID="xray-explode"
          />
          {hasRpm ? (
            <Toggle
              label={x.sound}
              on={sound}
              onPress={() => setSound((s) => !s)}
              testID="xray-sound"
            />
          ) : null}
        </View>
      </View>
      {past ? null : <Readings readings={readings} />}
      <ScrollView
        // Conteúdo novo começa do topo, sem herdar a rolagem do anterior.
        key={`${example?.id ?? 'car'}-${part ?? 'none'}`}
        style={[styles.panel, example && styles.panelShort]}
        contentContainerStyle={styles.panelContent}
      >
        {panel}
      </ScrollView>
      {example ? (
        <View style={styles.examples}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            accessibilityLabel={x.examplesLabel}
          >
            {XRAY_EXAMPLES.map((e) => (
              <Toggle
                key={e.id}
                label={x.examples[e.id]}
                on={example.id === e.id}
                onPress={() => pickExample(e.id)}
                testID={`xray-example-${e.id}`}
                wide
              />
            ))}
            <Toggle
              label={x.leaveExamples}
              on={false}
              onPress={() => pickExample(null)}
              testID="xray-example-leave"
              wide
            />
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPressIn={() => setRevving(true)}
            onPressOut={() => setRevving(false)}
            style={({ pressed }) => [styles.rev, pressed && styles.revOn]}
            testID="xray-rev"
          >
            <AppText variant="subtitle" color={colors.textOnPrimary}>
              {x.rev}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md },
  back: { width: touch.minSize, minHeight: touch.minSize, justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center' },
  // O desenho é sempre escuro, também no tema claro.
  stage: { flex: 1, minHeight: 220, backgroundColor: '#0E1235', overflow: 'hidden' },
  motion: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  // Por cima do desenho, para sobrar altura em celular pequeno.
  tools: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.sm,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  toggle: {
    flex: 1,
    minHeight: touch.minSize,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  toggleWide: { flex: 0, paddingHorizontal: spacing.md },
  exampleBanner: { padding: spacing.sm, alignItems: 'center' },
  examples: { gap: spacing.sm, paddingBottom: spacing.sm },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.md },
  rev: {
    minHeight: touch.buttonHeight,
    marginHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    backgroundImage: ctaGradient,
  },
  revOn: { opacity: 0.8 },
  toggleOn: { backgroundColor: colors.text, borderColor: colors.text },
  readings: { flexDirection: 'row', paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  cell: { flex: 1, alignItems: 'center' },
  panel: { flexGrow: 0, maxHeight: '28%' },
  panelShort: { maxHeight: '26%' },
  panelContent: { padding: spacing.md, gap: spacing.sm },
  fault: { gap: spacing.sm },
}));
