import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';

/** Início e amplitude do arco (graus, 0 = direita, sentido horário): de 135° a 405°. */
export const TACH_START = 135;
export const TACH_SWEEP = 270;

/**
 * Valor → ângulo do ponteiro. O valor real não é alterado: só o desenho fica dentro da escala
 * (valor acima do máximo encosta no fim, abaixo do mínimo no começo).
 */
export function needleAngle(value: number, min: number, max: number): number {
  const t = max > min ? Math.min(Math.max((value - min) / (max - min), 0), 1) : 0;
  return TACH_START + t * TACH_SWEEP;
}

/**
 * Duração do deslize do ponteiro entre duas leituras reais (guia: 120–250 ms). Só o desenho
 * se move; o número no centro é sempre o da última leitura recebida, sem valores inventados.
 */
export const NEEDLE_GLIDE_MS = 220;

const AnimatedPath = Animated.createAnimatedComponent(Path);

const rad = (deg: number) => (deg * Math.PI) / 180;
const polar = (c: number, r: number, deg: number) => ({
  x: c + r * Math.cos(rad(deg)),
  y: c + r * Math.sin(rad(deg)),
});
const arc = (c: number, r: number, from: number, to: number) => {
  const a = polar(c, r, from);
  const b = polar(c, r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
};

/**
 * Conta-giros: escala com marcas a cada 1.000 rpm (números × 1.000), ponteiro, arco até o
 * valor e o número digital no centro. Sem valor: só a escala, sem ponteiro (nunca zero).
 * A escala é ilustrativa: não marca faixa vermelha porque não sabemos o limite do motor.
 */
export function Tachometer({
  value,
  max = 7000,
  size = 240,
  valueText,
  unitText,
  caption,
  footnote,
  stale = false,
  accessibilityLabel,
  testID,
}: {
  value: number | null;
  max?: number;
  size?: number;
  valueText: string;
  unitText?: string;
  caption: string;
  footnote?: string;
  /** Leitura antiga: tudo mais apagado. */
  stale?: boolean;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const c = size / 2;
  const rTrack = c - 14;
  const rTicks = rTrack - 10;
  const rLabels = rTrack - 30;
  const steps = Math.round(max / 1000);
  const target = value === null ? null : needleAngle(value, 0, max);
  const reduced = useReducedMotion();
  // Ângulo desenhado: desliza até o alvo; começa no início da escala.
  const angle = useSharedValue(target ?? TACH_START);
  useEffect(() => {
    if (target === null) return;
    angle.set(
      reduced
        ? target
        : withTiming(target, { duration: NEEDLE_GLIDE_MS, easing: Easing.out(Easing.cubic) }),
    );
  }, [angle, target, reduced]);
  const needleLength = rTrack - 22;
  const arcLength = (rTrack * Math.PI * TACH_SWEEP) / 180;
  const needleStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.get()}deg` }],
  }));
  const fillProps = useAnimatedProps(() => ({
    strokeDashoffset: arcLength * (1 - (angle.get() - TACH_START) / TACH_SWEEP),
  }));
  const fill = colors.primary;
  return (
    <View
      style={[styles.wrap, { width: size }, stale && styles.stale]}
      accessible
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <Svg width={size} height={size} importantForAccessibility="no-hide-descendants">
        <Circle cx={c} cy={c} r={rTrack - 6} fill={colors.surfaceMuted} opacity={0.5} />
        <Path
          d={arc(c, rTrack, TACH_START, TACH_START + TACH_SWEEP)}
          stroke={colors.border}
          strokeWidth={8}
          strokeLinecap="round"
          fill="none"
        />
        {target !== null && target > TACH_START ? (
          <AnimatedPath
            d={arc(c, rTrack, TACH_START, TACH_START + TACH_SWEEP)}
            stroke={fill}
            strokeWidth={8}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={[arcLength, arcLength]}
            animatedProps={fillProps}
            testID="tach-fill"
          />
        ) : null}
        {Array.from({ length: steps * 2 + 1 }, (_, i) => {
          const deg = TACH_START + (i / (steps * 2)) * TACH_SWEEP;
          const major = i % 2 === 0;
          const a = polar(c, rTicks, deg);
          const b = polar(c, rTicks - (major ? 10 : 5), deg);
          return (
            <Line
              key={`t${i}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={major ? colors.text : colors.textSecondary}
              strokeWidth={major ? 2 : 1}
              opacity={major ? 0.9 : 0.6}
            />
          );
        })}
        {Array.from({ length: steps + 1 }, (_, i) => {
          const p = polar(c, rLabels, TACH_START + (i / steps) * TACH_SWEEP);
          return (
            <SvgText
              key={`l${i}`}
              x={p.x}
              y={p.y + 4}
              fontSize={11}
              fontWeight="600"
              fill={colors.textSecondary}
              textAnchor="middle"
            >
              {String(i)}
            </SvgText>
          );
        })}
      </Svg>
      {target !== null ? (
        // Ponteiro desenhado apontando para a direita e girado em volta do centro.
        <Animated.View
          style={[styles.needle, { width: size, height: size }, needleStyle]}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          testID="tach-needle"
        >
          <Svg width={size} height={size}>
            <Line
              x1={c}
              y1={c}
              x2={c + needleLength}
              y2={c}
              stroke={colors.accent}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <Circle cx={c} cy={c} r={6} fill={colors.accent} />
          </Svg>
        </Animated.View>
      ) : null}
      <View style={[styles.center, { top: c + 6 }]}>
        <AppText variant="hero" numberOfLines={1} adjustsFontSizeToFit>
          {valueText}
        </AppText>
        {unitText ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {unitText}
          </AppText>
        ) : null}
      </View>
      {/* Legendas abaixo do desenho (antes ficavam por cima dos números 0 e 7). */}
      <View style={styles.bottom}>
        <AppText variant="label" color={colors.textSecondary} style={styles.upper}>
          {caption}
        </AppText>
        {footnote ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {footnote}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { alignSelf: 'center', alignItems: 'center' },
  stale: { opacity: 0.55 },
  needle: { position: 'absolute', top: 0, left: 0 },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bottom: { alignItems: 'center', marginTop: -spacing.md, gap: 2 },
  upper: { textTransform: 'uppercase', letterSpacing: 0.6 },
}));
