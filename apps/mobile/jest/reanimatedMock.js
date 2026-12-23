/**
 * Reanimated 4 precisa do módulo nativo (worklets). O mock oficial tenta iniciar o
 * módulo real no ambiente "native" do jest-expo e quebra; aqui fica um mock mínimo
 * só com o que o app usa (src/design-system/motion.tsx). Animação vira estado final.
 * Revisar quando o Reanimated corrigir o mock oficial.
 */
module.exports = (() => {
  const { View } = require('react-native');
  // Construtor de animação de entrada: qualquer encadeamento devolve o próprio objeto.
  const builder = new Proxy(
    {},
    { get: (target, key) => (key === 'then' ? undefined : () => builder) },
  );
  const identity = (v) => v;
  const { createElement, forwardRef } = require('react');
  // Componente animado: as props animadas viram props comuns (estado final).
  const createAnimatedComponent = (Component) => {
    const AnimatedComponent = forwardRef(({ animatedProps, ...rest }, ref) =>
      createElement(Component, { ...rest, ...(animatedProps || {}), ref }),
    );
    AnimatedComponent.displayName = 'AnimatedMock';
    return AnimatedComponent;
  };
  const Animated = { View, createAnimatedComponent };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    Easing: new Proxy({}, { get: () => () => identity }),
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    FadeInDown: builder,
    ZoomIn: builder,
    useSharedValue: (initial) => {
      let value = initial;
      return { get: () => value, set: (v) => (value = v) };
    },
    useAnimatedStyle: (fn) => fn(),
    useAnimatedProps: (fn) => fn(),
    useReducedMotion: () => false,
    withTiming: identity,
    withSpring: identity,
    withDelay: (_ms, v) => v,
    withRepeat: identity,
    withSequence: (...steps) => steps.at(-1),
    cancelAnimation: () => undefined,
  };
})();
