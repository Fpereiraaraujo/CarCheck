import { useEffect, type ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

/**
 * Movimento do app: curto, discreto e sempre desligado quando o celular pede
 * "remover animações" (ReduceMotion.System nas entradas; useReducedMotion no resto).
 */

const STAGGER_MS = 70;

/**
 * Bloco que entra subindo e aparecendo. `index` escalona blocos vizinhos.
 * Usa valores animados em vez de animação de entrada (`entering`): nas abas, uma tela montada
 * por baixo da pilha podia ficar presa invisível (visto no emulador). Assim, o estado final
 * (visível, no lugar) sempre chega no próximo quadro.
 */
export function Appear({
  index = 0,
  children,
  style,
}: {
  index?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const t = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      t.set(1);
      return;
    }
    t.set(
      withDelay(
        index * STAGGER_MS,
        withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }),
      ),
    );
  }, [t, reduced, index]);
  const animated = useAnimatedStyle(() => ({
    opacity: t.get(),
    transform: [{ translateY: (1 - t.get()) * 12 }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/**
 * Flutua devagar para cima e para baixo (carro do Início) por alguns segundos e para:
 * animação sem fim gasta bateria e atrapalha leitor de tela. Parado com "remover animações".
 */
export function Float({ children, distance = 4 }: { children: ReactNode; distance?: number }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.set(withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), 8, true));
  }, [t, reduced]);
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: -distance * t.get() }],
  }));
  return <Animated.View style={animated}>{children}</Animated.View>;
}

/** Ícone de destaque que "salta" ao aparecer (resultado da verificação). */
export function PopIn({ children, delay = 120 }: { children: ReactNode; delay?: number }) {
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(12).delay(delay).reduceMotion(ReduceMotion.System)}
    >
      {children}
    </Animated.View>
  );
}

export type ScalePressableProps = PressableProps & {
  /** Estilo do invólucro animado (largura, flex na grade). */
  containerStyle?: StyleProp<ViewStyle>;
  /** Quanto encolhe ao tocar. */
  pressedScale?: number;
};

/** Pressable que encolhe um pouco ao tocar e volta com mola: dá "peso" ao toque. */
export function ScalePressable({
  containerStyle,
  pressedScale = 0.96,
  onPressIn,
  onPressOut,
  ...props
}: ScalePressableProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={[containerStyle, animated]}>
      <Pressable
        {...props}
        onPressIn={(e) => {
          if (!reduced && !props.disabled) scale.set(withTiming(pressedScale, { duration: 90 }));
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          if (!reduced) scale.set(withSpring(1, { damping: 14, stiffness: 260 }));
          onPressOut?.(e);
        }}
      />
    </Animated.View>
  );
}

function RadarRing({ delay, color, size }: { delay: number; color: string; size: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(
      withDelay(
        delay,
        withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false),
      ),
    );
  }, [t, delay]);
  const animated = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - t.get()),
    transform: [{ scale: 1 + t.get() * 1.4 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: color,
        },
        animated,
      ]}
    />
  );
}

/**
 * Ondas saindo do ícone enquanto a central é lida. Com "remover animações"
 * ligado, fica só o ícone parado (o progresso continua na barra e no texto).
 */
export function Radar({
  color,
  size = 72,
  children,
  testID,
}: {
  color: string;
  size?: number;
  children: ReactNode;
  testID?: string;
}) {
  const reduced = useReducedMotion();
  const box = size * 2.6;
  return (
    <View
      testID={testID}
      importantForAccessibility="no-hide-descendants"
      style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}
    >
      {reduced ? null : (
        <>
          <RadarRing delay={0} color={color} size={size} />
          <RadarRing delay={600} color={color} size={size} />
          <RadarRing delay={1200} color={color} size={size} />
        </>
      )}
      {children}
    </View>
  );
}
