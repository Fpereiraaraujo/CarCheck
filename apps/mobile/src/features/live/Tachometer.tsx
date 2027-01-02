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

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { brandCoral, brandFont } from '@/design-system/tokens';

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

/** Raios do desenho (fora para dentro): arco do valor, marcas e números das pontas. */
export function tachGeometry(size: number) {
  const c = size / 2;
  const stroke = size * 0.052;
  const rArc = c - stroke * 1.2;
  const rTicks = rArc - stroke * 1.2;
  return { c, stroke, rArc, rTicks, rLabels: rTicks - size * 0.09 };
}

/**
 * Mostrador do Ao vivo (30/12): arco grosso coral até o valor, bolinha branca na ponta, marcas por
 * dentro e o número grande no centro. Serve para rotação e velocidade, do bloco pequeno à tela
 * deitada. Sem valor: só a escala, sem arco nem bolinha (nunca zero). A escala é ilustrativa: não
 * marca faixa vermelha porque não sabemos o limite do motor.
 */
export function Tachometer({
  value,
  max = 7000,
  majorStep = 1000,
  maxText = copy.live.rpmMax,
  size = 260,
  valueText,
  unitText,
  caption,
  stale = false,
  accessibilityLabel,
  testID,
}: {
  value: number | null;
  max?: number;
  /** Distância entre as marcas maiores, na unidade do valor. */
  majorStep?: number;
  /** Número escrito no fim da escala. */
  maxText?: string;
  size?: number;
  valueText: string;
  unitText?: string;
  /** Nome do mostrador, embaixo. */
  caption: string;
  /** Leitura antiga: tudo mais apagado. */
  stale?: boolean;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { c, stroke, rTicks, rLabels, rArc } = tachGeometry(size);
  const steps = Math.round(max / majorStep);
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
  const full = arc(c, rArc, TACH_START, TACH_START + TACH_SWEEP);
  const height = Math.round(size * 0.93);
  return (
    <View
      style={[styles.wrap, { width: size }, stale && styles.stale]}
      accessible
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <View style={{ width: size, height }}>
        <Svg width={size} height={size} importantForAccessibility="no-hide-descendants">
          <Path
            d={full}
            stroke={colors.border}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
          />
          {target !== null && target > TACH_START ? (
            <AnimatedPath
              d={full}
              stroke={brandCoral}
              strokeWidth={stroke}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={[arcLength, arcLength]}
              animatedProps={fillProps}
              testID="tach-fill"
            />
          ) : null}
          {Array.from({ length: minor + 1 }, (_, i) => {
            const deg = TACH_START + (i / minor) * TACH_SWEEP;
            const major = i % 4 === 0;
            const a = polar(c, rTicks, deg);
            const b = polar(c, rTicks - size * (major ? 0.035 : 0.018), deg);
            return (
              <Line
                key={`t${i}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={colors.textSecondary}
                strokeOpacity={major ? 0.9 : 0.4}
                strokeWidth={size * (major ? 0.009 : 0.005)}
                strokeLinecap="round"
              />
            );
          })}
          {[
            { text: '0', deg: TACH_START },
            { text: maxText, deg: TACH_START + TACH_SWEEP },
          ].map(({ text, deg }) => {
            const p = polar(c, rLabels, deg);
            return (
              <SvgText
                key={deg}
                x={p.x}
                y={p.y + 2}
                fontSize={Math.max(10, size * 0.05)}
                fontWeight="600"
                fontFamily={brandFont}
                fill={colors.textSecondary}
                textAnchor="middle"
              >
                {text}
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
              <Circle
                cx={c + rArc}
                cy={c}
                r={stroke * 0.72}
                fill="#FFFFFF"
                stroke={brandCoral}
                strokeWidth={stroke * 0.36}
              />
            </Svg>
          </Animated.View>
        ) : null}
        {/* O texto do meio é parte do desenho: fica dentro do anel, com letra grande também. */}
        <View style={[styles.center, { top: c - size * 0.15, paddingHorizontal: size * 0.2 }]}>
          <AppText
            variant="hero"
            style={{ fontSize: size * 0.21, lineHeight: size * 0.24 }}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.1}
          >
            {valueText}
          </AppText>
          {unitText ? (
            <AppText
              variant="caption"
              color={colors.textSecondary}
              // Mais estreito que o número: embaixo o anel fecha, e o texto encostava nele.
              style={[styles.unit, { marginHorizontal: size * 0.04 }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              maxFontSizeMultiplier={1}
            >
              {unitText}
            </AppText>
          ) : null}
        </View>
        <View style={[styles.center, { bottom: 0, paddingHorizontal: size * 0.2 }]}>
          <AppText
            variant="label"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            maxFontSizeMultiplier={1.1}
          >
            {caption}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { alignSelf: 'center', alignItems: 'center' },
  stale: { opacity: 0.55 },
  needle: { position: 'absolute', top: 0, left: 0 },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  unit: { textAlign: 'center' },
}));
