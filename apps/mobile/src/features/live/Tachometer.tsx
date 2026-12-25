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
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { arcEnd, arcStart, brandFont, spacing } from '@/design-system/tokens';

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

/** Raios do desenho (fora para dentro): marcas, números da escala e o arco do valor. */
export function tachGeometry(size: number) {
  const c = size / 2;
  return { c, rTicks: c - 4, rLabels: c - 32, rArc: c - 50 };
}

/**
 * Conta-giros (estilo de 21/12): marcas a cada 250 rpm (coral até o valor), números × 1.000,
 * arco coral com brilho até o valor, bolinha branca na ponta e o número grande no centro.
 * Sem valor: só a escala, sem arco nem bolinha (nunca zero). A escala é ilustrativa: não marca
 * faixa vermelha porque não sabemos o limite do motor.
 */
export function Tachometer({
  value,
  max = 7000,
  size = 260,
  valueText,
  unitText,
  subText,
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
  /** Segunda linha em destaque: a rotação, quando o número grande é a velocidade. */
  subText?: string;
  caption: string;
  footnote?: string;
  /** Leitura antiga: tudo mais apagado. */
  stale?: boolean;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { c, rTicks, rLabels, rArc } = tachGeometry(size);
  const steps = Math.round(max / 1000);
  const minor = steps * 4;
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
  const arcLength = (rArc * Math.PI * TACH_SWEEP) / 180;
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.get()}deg` }],
  }));
  const fillProps = useAnimatedProps(() => ({
    strokeDashoffset: arcLength * (1 - (angle.get() - TACH_START) / TACH_SWEEP),
  }));
  const glowProps = useAnimatedProps(() => ({
    strokeDashoffset: arcLength * (1 - (angle.get() - TACH_START) / TACH_SWEEP),
  }));
  const full = arc(c, rArc, TACH_START, TACH_START + TACH_SWEEP);
  const height = Math.round(size * 0.86);
  return (
    <View
      style={[styles.wrap, { width: size }, stale && styles.stale]}
      accessible
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <View style={{ width: size, height }}>
        <Svg width={size} height={size} importantForAccessibility="no-hide-descendants">
          <Defs>
            <LinearGradient id="tachArc" x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor={arcStart} />
              <Stop offset="1" stopColor={arcEnd} />
            </LinearGradient>
          </Defs>
          <Path d={full} stroke={colors.border} strokeWidth={3} fill="none" />
          {target !== null && target > TACH_START ? (
            <>
              <AnimatedPath
                d={full}
                stroke="#FF4E63"
                strokeOpacity={0.25}
                strokeWidth={16}
                fill="none"
                strokeDasharray={[arcLength, arcLength]}
                animatedProps={glowProps}
              />
              <AnimatedPath
                d={full}
                stroke="url(#tachArc)"
                strokeWidth={5}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={[arcLength, arcLength]}
                animatedProps={fillProps}
                testID="tach-fill"
              />
            </>
          ) : null}
          {Array.from({ length: minor + 1 }, (_, i) => {
            const deg = TACH_START + (i / minor) * TACH_SWEEP;
            const major = i % 4 === 0;
            const lit = target !== null && deg <= target + 0.01;
            const a = polar(c, rTicks, deg);
            const b = polar(c, rTicks - (major ? 14 : 8), deg);
            return (
              <Line
                key={`t${i}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={lit ? '#FF5A5F' : colors.textSecondary}
                strokeOpacity={lit ? 1 : 0.45}
                strokeWidth={major ? 2.4 : 1.4}
                strokeLinecap="round"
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
                fontSize={12}
                fontWeight="600"
                fontFamily={brandFont}
                fill={colors.textSecondary}
                textAnchor="middle"
              >
                {String(i)}
              </SvgText>
            );
          })}
        </Svg>
        {target !== null ? (
          // Bolinha branca na ponta do arco, girada em volta do centro.
          <Animated.View
            style={[styles.needle, { width: size, height: size }, knobStyle]}
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            testID="tach-needle"
          >
            <Svg width={size} height={size}>
              <Circle cx={c + rArc} cy={c} r={6} fill="#FFFFFF" stroke="#FF5A5F" strokeWidth={3} />
            </Svg>
          </Animated.View>
        ) : null}
        {/* O texto do meio é parte do desenho: fica dentro do anel, com letra grande também. */}
        <View style={[styles.center, { top: c - 46, paddingHorizontal: size * 0.2 }]}>
          {subText ? null : (
            <Ionicons name="pulse" size={22} color="#FF5A5F" importantForAccessibility="no" />
          )}
          <AppText
            variant="hero"
            style={subText ? styles.big : undefined}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {valueText}
          </AppText>
          <AppText
            variant="caption"
            color={colors.textSecondary}
            // Mais estreito que o número: embaixo o anel fecha, e o texto encostava nele.
            style={[styles.unit, { marginHorizontal: size * 0.06 }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            maxFontSizeMultiplier={1}
          >
            {unitText ?? caption}
          </AppText>
          {subText ? (
            <AppText
              variant="bodyStrong"
              color={colors.accent}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.1}
            >
              {subText}
            </AppText>
          ) : null}
        </View>
      </View>
      {footnote ? (
        <AppText variant="caption" color={colors.textSecondary} style={styles.foot}>
          {footnote}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { alignSelf: 'center', alignItems: 'center' },
  stale: { opacity: 0.55 },
  needle: { position: 'absolute', top: 0, left: 0 },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  unit: { fontSize: 14 },
  big: { fontSize: 60, lineHeight: 64 },
  foot: { textAlign: 'center', marginTop: -spacing.sm },
}));
