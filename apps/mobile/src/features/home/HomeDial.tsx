import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { arcEnd, arcStart, ctaGradient, radius } from '@/design-system/tokens';

const START = 135;
const SWEEP = 270;
const TICKS = 72;
/** Largura das imagens do carro em relação ao anel, e a proporção delas (720 × 461). */
const CAR = 0.86;
const RATIO = 461 / 720;
/** Com "remover animações", o carro fica parado meio inteiro, meio Raio-X. */
const HALF = 0.46;

const SOLID = require('../../../assets/images/car-solid.webp');
const XRAY = require('../../../assets/images/car-xray.webp');

const rad = (d: number) => (d * Math.PI) / 180;

/** Anel, marcas e chão: desenho parado, feito uma vez. */
function Ring({ size }: { size: number }) {
  const c = size / 2;
  const R = size * 0.41;
  const r = R - 8;
  const p = (dist: number, deg: number) => ({
    x: c + dist * Math.cos(rad(deg)),
    y: c + dist * Math.sin(rad(deg)),
  });
  const a = p(r, START);
  const b = p(r, START + SWEEP);
  const arc = `M ${a.x} ${a.y} A ${r} ${r} 0 1 1 ${b.x} ${b.y}`;
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="homeArc" x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor={arcStart} />
          <Stop offset="1" stopColor={arcEnd} />
        </LinearGradient>
        <RadialGradient id="homeDisc" cx="50%" cy="45%" r="55%">
          <Stop offset="0" stopColor="#5A62EE" stopOpacity={0.75} />
          <Stop offset="0.6" stopColor="#3A41BE" stopOpacity={0.4} />
          <Stop offset="1" stopColor="#1A1F5E" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={c} cy={c} r={r} fill="url(#homeDisc)" />
      {[0.36, 0.27].map((k) => (
        <Ellipse
          key={k}
          cx={c}
          cy={c + size * 0.13}
          rx={size * k}
          ry={size * k * 0.34}
          stroke="#8C94FF"
          strokeOpacity={0.35}
          strokeWidth={1}
          fill="none"
        />
      ))}
      {Array.from({ length: TICKS }, (_, k) => {
        const deg = START + (SWEEP * k) / (TICKS - 1);
        const major = k % 6 === 0;
        const from = p(R + 6, deg);
        const to = p(R + (major ? 17 : 11), deg);
        return (
          <Line
            key={k}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke="#FF5A5F"
            strokeOpacity={0.35 + (0.65 * k) / (TICKS - 1)}
            strokeWidth={major ? 2.2 : 1.2}
            strokeLinecap="round"
          />
        );
      })}
      {/* Brilho do arco: traços largos e transparentes por baixo do traço fino. */}
      <Path d={arc} stroke="#FF4E63" strokeOpacity={0.12} strokeWidth={22} fill="none" />
      <Path d={arc} stroke="#FF4E63" strokeOpacity={0.22} strokeWidth={12} fill="none" />
      <Path d={arc} stroke="url(#homeArc)" strokeWidth={4} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/** Ponto de luz com cauda que corre pelo anel. */
function Comet({ size }: { size: number }) {
  const c = size / 2;
  const r = size * 0.41 - 8;
  const at = (deg: number) => `${c + r * Math.cos(rad(deg))} ${c + r * Math.sin(rad(deg))}`;
  const head = -90;
  return (
    <Svg width={size} height={size}>
      {[42, 28, 15].map((tail, k) => (
        <Path
          key={tail}
          d={`M ${at(head - tail)} A ${r} ${r} 0 0 1 ${at(head)}`}
          stroke="#FFE3D6"
          strokeOpacity={0.16 + k * 0.2}
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <Circle cx={c} cy={c - r} r={9} fill="#FFB59A" fillOpacity={0.35} />
      <Circle cx={c} cy={c - r} r={4} fill="#FFFFFF" />
    </Svg>
  );
}

/**
 * Anel do Início: uma faixa de luz passa pelo carro e mostra o Raio-X por dentro, uma luz corre
 * pelo anel e o brilho pulsa. É só moldura: não mede nada nem dá nota ao carro (sem nota de
 * saúde, regra do projeto). O carro é o genérico do Raio-X, não o modelo cadastrado.
 *
 * Tudo por deslocamento e opacidade, na thread da interface, e só com a tela aberta (`active`).
 */
export function HomeDial({ size, active }: { size: number; active: boolean }) {
  const reduced = useReducedMotion();
  const w = size * CAR;
  const h = w * RATIO;
  const left = (size - w) / 2;
  const top = size * 0.5 - h / 2;

  /** Onde está a faixa de luz: 1 = carro inteiro, 0 = Raio-X inteiro. */
  const scan = useSharedValue(HALF);
  const beam = useSharedValue(0);
  const turn = useSharedValue(0);
  const breath = useSharedValue(0);

  useEffect(() => {
    if (reduced || !active) {
      for (const v of [scan, beam, turn, breath]) cancelAnimation(v);
      scan.set(HALF);
      beam.set(0);
      return;
    }
    const pass = { duration: 1700, easing: Easing.inOut(Easing.cubic) };
    const flash = (wait: number) => [
      withDelay(wait, withTiming(1, { duration: 200 })),
      withDelay(1300, withTiming(0, { duration: 200 })),
    ];
    scan.set(1);
    // Mesmo passo nos dois: espera, abre o Raio-X, mostra por mais tempo e fecha.
    scan.set(
      withRepeat(
        withSequence(withDelay(900, withTiming(0, pass)), withDelay(3600, withTiming(1, pass))),
        -1,
      ),
    );
    beam.set(withRepeat(withSequence(...flash(900), ...flash(3600)), -1));
    turn.set(0);
    turn.set(withRepeat(withTiming(360, { duration: 7000, easing: Easing.linear }), -1));
    breath.set(
      withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
    return () => {
      for (const v of [scan, beam, turn, breath]) cancelAnimation(v);
    };
  }, [reduced, active, scan, beam, turn, breath]);

  // Duas janelas que se encontram na faixa de luz: o carro inteiro à esquerda, o Raio-X à
  // direita. A janela anda e a imagem anda ao contrário, então o carro fica parado.
  const solidWindow = useAnimatedStyle(() => ({
    transform: [{ translateX: (scan.get() - 1) * w }],
  }));
  const solidImage = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - scan.get()) * w }],
  }));
  const xrayWindow = useAnimatedStyle(() => ({ transform: [{ translateX: scan.get() * w }] }));
  const xrayImage = useAnimatedStyle(() => ({ transform: [{ translateX: -scan.get() * w }] }));
  const beamStyle = useAnimatedStyle(() => ({
    // Apaga perto das pontas: a luz só aparece sobre o carro.
    opacity: beam.get() * Math.min(1, scan.get() * 10, (1 - scan.get()) * 10),
    transform: [{ translateX: scan.get() * w }],
  }));
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * breath.get() }] }));
  const halo = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.65 * breath.get(),
    transform: [{ scale: 0.96 + 0.06 * breath.get() }],
  }));

  const image = { width: w, height: h };
  const still = reduced || !active;
  return (
    <View
      style={{ width: size, height: size * 0.95, alignSelf: 'center' }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      testID="home-dial"
    >
      <Animated.View
        style={[
          styles.halo,
          {
            left: size * 0.12,
            top: size * 0.12,
            width: size * 0.76,
            height: size * 0.76,
            borderRadius: size,
          },
          halo,
        ]}
      />
      <Ring size={size} />
      {still ? null : (
        <Animated.View style={[styles.layer, { width: size, height: size }, spin]}>
          <Comet size={size} />
        </Animated.View>
      )}
      <Animated.View style={[styles.layer, image, { left, top }, float]}>
        <Animated.View style={[styles.window, image, solidWindow]}>
          <Animated.View style={solidImage}>
            <Image source={SOLID} style={image} fadeDuration={0} />
          </Animated.View>
        </Animated.View>
        <Animated.View style={[styles.window, image, xrayWindow]}>
          <Animated.View style={xrayImage}>
            <Image source={XRAY} style={image} fadeDuration={0} />
          </Animated.View>
        </Animated.View>
        <Animated.View style={[styles.beam, { height: h * 1.16, top: -h * 0.08 }, beamStyle]}>
          <View style={styles.beamGlow} />
          <View style={styles.beamLine} />
        </Animated.View>
      </Animated.View>
      <View style={[styles.cta, { top: size * 0.83 }]}>
        <Ionicons name="cube-outline" size={18} color="#FFFFFF" />
        <AppText variant="bodyStrong" color="#FFFFFF" style={styles.ctaText}>
          {copy.home.openXray}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0 },
  halo: { position: 'absolute', boxShadow: '0 0 46px rgba(255,78,99,0.55)' },
  window: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  beam: { position: 'absolute', left: -24, width: 48, alignItems: 'center' },
  beamGlow: {
    ...StyleSheet.absoluteFill,
    backgroundImage:
      'linear-gradient(90deg, rgba(255,122,124,0) 0%, rgba(255,150,120,0.55) 50%, rgba(255,122,124,0) 100%)',
  },
  beamLine: {
    width: 2.5,
    flex: 1,
    borderRadius: 2,
    backgroundColor: '#FFF1EA',
    boxShadow: '0 0 12px #FF7A7C',
  },
  cta: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: '#F2475C',
    backgroundImage: ctaGradient,
    boxShadow: '0 4px 18px rgba(255,78,99,0.5)',
  },
  // 19 pt em negrito: branco sobre coral só passa no contraste como texto grande.
  ctaText: { fontSize: 19, lineHeight: 24, fontWeight: '700' },
});
