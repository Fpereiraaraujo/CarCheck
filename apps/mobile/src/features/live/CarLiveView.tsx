import type { LiveSnapshot, Reading } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { copy } from '@/copy/pt-BR';
import { AppText, Gauge, gaugeFraction } from '@/design-system/components';
import { formatNumber, formatReading, unitLabel, withUnit } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, type IconName } from '@/design-system/tokens';

/** Valor para mostrar (OK ou último valor STALE) ou null. Ausente nunca vira zero. */
function shown(reading: Reading<number> | undefined) {
  if (reading?.status === 'OK') return { value: reading.value, unit: reading.unit, stale: false };
  if (reading?.status === 'STALE')
    return { value: reading.lastValue, unit: reading.unit, stale: true };
  return null;
}

/** Proporção do desenho: altura = largura × CAR_RATIO. */
export const CAR_RATIO = 1.5;

/**
 * Carro visto de cima, frente para cima, com cada leitura no lugar em que acontece: rotação e
 * temperatura no capô, bateria no canto do motor, velocidade na roda, acelerador e carga na
 * cabine. Desenho original e só decorativo: os valores e rótulos acessíveis estão nos textos.
 */
export function CarLiveView({
  snapshot,
  width,
  dimmed,
}: {
  snapshot: LiveSnapshot;
  width: number;
  /** Leitura pausada: tudo mais apagado. */
  dimmed: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const w = width;
  const h = Math.round(width * CAR_RATIO);
  const r = snapshot.readings;
  const rpm = shown(r.ENGINE_RPM);
  const rpmText = r.ENGINE_RPM ? formatReading(r.ENGINE_RPM).text : copy.common.notRequested;
  const gauge = Math.round(w * 0.34);

  // Carroceria: frente arredondada (topo), traseira reta, cintura na cabine.
  const body = `M ${w * 0.3} ${h * 0.03}
    Q ${w * 0.5} ${h * 0.0} ${w * 0.7} ${h * 0.03}
    Q ${w * 0.8} ${h * 0.06} ${w * 0.8} ${h * 0.16}
    L ${w * 0.8} ${h * 0.92}
    Q ${w * 0.8} ${h * 0.98} ${w * 0.7} ${h * 0.98}
    L ${w * 0.3} ${h * 0.98}
    Q ${w * 0.2} ${h * 0.98} ${w * 0.2} ${h * 0.92}
    L ${w * 0.2} ${h * 0.16}
    Q ${w * 0.2} ${h * 0.06} ${w * 0.3} ${h * 0.03} Z`;
  const windshield = `M ${w * 0.25} ${h * 0.43} Q ${w * 0.5} ${h * 0.38} ${w * 0.75} ${h * 0.43}
    L ${w * 0.71} ${h * 0.5} Q ${w * 0.5} ${h * 0.47} ${w * 0.29} ${h * 0.5} Z`;
  const rear = `M ${w * 0.29} ${h * 0.84} Q ${w * 0.5} ${h * 0.86} ${w * 0.71} ${h * 0.84}
    L ${w * 0.74} ${h * 0.9} Q ${w * 0.5} ${h * 0.92} ${w * 0.26} ${h * 0.9} Z`;
  const wheel = (x: number, y: number) => (
    <Rect
      x={w * x}
      y={h * y}
      width={w * 0.07}
      height={h * 0.13}
      rx={w * 0.025}
      fill={colors.text}
      opacity={0.55}
    />
  );

  return (
    <View
      style={{ width: w, height: h, alignSelf: 'center', opacity: dimmed ? 0.6 : 1 }}
      testID="live-car"
    >
      <Svg
        width={w}
        height={h}
        style={{ position: 'absolute' }}
        importantForAccessibility="no-hide-descendants"
      >
        {wheel(0.145, 0.15)}
        {wheel(0.785, 0.15)}
        {wheel(0.145, 0.72)}
        {wheel(0.785, 0.72)}
        <Path d={body} fill={colors.surfaceMuted} stroke={colors.border} strokeWidth={2} />
        <Path d={windshield} fill={colors.primarySoft} opacity={0.8} />
        <Path d={rear} fill={colors.primarySoft} opacity={0.6} />
        {/* faróis */}
        <Circle cx={w * 0.31} cy={h * 0.06} r={w * 0.025} fill={colors.accent} opacity={0.8} />
        <Circle cx={w * 0.69} cy={h * 0.06} r={w * 0.025} fill={colors.accent} opacity={0.8} />
        {/* bancos */}
        <Rect
          x={w * 0.29}
          y={h * 0.55}
          width={w * 0.17}
          height={h * 0.12}
          rx={w * 0.03}
          fill={colors.border}
          opacity={0.7}
        />
        <Rect
          x={w * 0.54}
          y={h * 0.55}
          width={w * 0.17}
          height={h * 0.12}
          rx={w * 0.03}
          fill={colors.border}
          opacity={0.7}
        />
        <Rect
          x={w * 0.29}
          y={h * 0.7}
          width={w * 0.42}
          height={h * 0.1}
          rx={w * 0.03}
          fill={colors.border}
          opacity={0.5}
        />
      </Svg>

      {/* Capô: rotação no medidor */}
      <View style={[styles.abs, { top: h * 0.085, left: (w - gauge) / 2 }]}>
        <Gauge
          fraction={rpm ? gaugeFraction(rpm.value, 0, 7000) : null}
          dimmed={rpm?.stale ?? false}
          size={gauge}
          stroke={8}
          trackColor={colors.border}
          accessibilityLabel={`${copy.result.readings.ENGINE_RPM}: ${rpmText}`}
          testID="live-ENGINE_RPM"
        >
          {rpm ? (
            <>
              <AppText variant="metric" numberOfLines={1} adjustsFontSizeToFit>
                {formatNumber(rpm.value, rpm.unit)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {unitLabel(rpm.unit)}
              </AppText>
            </>
          ) : (
            <AppText variant="caption" color={colors.textSecondary} style={styles.center}>
              {rpmText}
            </AppText>
          )}
        </Gauge>
      </View>

      <Chip
        icon="thermometer-outline"
        label={copy.live.car.coolant}
        reading={r.COOLANT_TEMP}
        style={{ top: h * 0.315, left: w * 0.25, width: w * 0.5 }}
        testID="live-COOLANT_TEMP"
      />
      <Chip
        icon="battery-charging-outline"
        label={copy.live.car.voltage}
        reading={r.CONTROL_MODULE_VOLTAGE}
        style={{ top: h * 0.005, right: 0, width: w * 0.38 }}
        testID="live-CONTROL_MODULE_VOLTAGE"
      />
      <Chip
        icon="speedometer-outline"
        label={copy.live.car.speed}
        reading={r.VEHICLE_SPEED}
        style={{ top: h * 0.005, left: 0, width: w * 0.38 }}
        testID="live-VEHICLE_SPEED"
      />
      <Chip
        icon="trending-up-outline"
        label={copy.live.car.throttle}
        reading={r.THROTTLE_POS}
        style={{ top: h * 0.52, left: w * 0.02, width: w * 0.42 }}
        testID="live-THROTTLE_POS"
      />
      <Chip
        icon="barbell-outline"
        label={copy.live.car.load}
        reading={r.ENGINE_LOAD}
        style={{ top: h * 0.52, right: w * 0.02, width: w * 0.42 }}
        testID="live-ENGINE_LOAD"
      />
    </View>
  );
}

function Chip({
  icon,
  label,
  reading,
  style,
  testID,
}: {
  icon: IconName;
  label: string;
  reading: Reading<number> | undefined;
  style: { top: number; left?: number; right?: number; width: number };
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { text, available } = reading
    ? formatReading(reading)
    : { text: copy.common.notRequested, available: false };
  const value = shown(reading);
  return (
    <View
      style={[styles.abs, styles.chip, style, value?.stale && styles.stale]}
      accessible
      accessibilityLabel={`${label}: ${text}`}
      testID={testID}
    >
      <View style={styles.chipHead}>
        <Ionicons name={icon} size={14} color={colors.accent} importantForAccessibility="no" />
        <AppText
          variant="caption"
          color={colors.textSecondary}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={styles.flex}
        >
          {label}
        </AppText>
      </View>
      <AppText
        variant={available ? 'bodyStrong' : 'caption'}
        color={available ? colors.text : colors.textSecondary}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value ? withUnit(value.value, value.unit) : text}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  abs: { position: 'absolute' },
  center: { textAlign: 'center', maxWidth: 90 },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stale: { opacity: 0.6 },
  chipHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flex: { flexShrink: 1 },
}));
