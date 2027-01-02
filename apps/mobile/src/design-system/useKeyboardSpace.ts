import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  View,
} from 'react-native';

/** Folga abaixo do campo: cabe o botão que costuma vir logo depois ("Salvar data"). */
const FIELD_MARGIN = 88;

/** Quanto do teclado cobre uma área que começa em `y` e tem `height` (0 se não cobre). */
export function keyboardOverlap(y: number, height: number, keyboardTop: number): number {
  const overlap = y + height - keyboardTop;
  return Number.isFinite(overlap) && height > 0 ? Math.max(0, overlap) : 0;
}

/** Quanto rolar para o campo e a folga aparecerem, sem empurrar o próprio campo para fora. */
export function scrollToField(
  field: { y: number; height: number },
  list: { y: number; height: number },
): number {
  const hidden = field.y + field.height + FIELD_MARGIN - (list.y + list.height);
  return Math.max(0, Math.min(hidden, field.y - list.y));
}

/**
 * Com o app de borda a borda, o Android não encolhe a janela quando o teclado abre: ele fica por
 * cima. Aqui a tela reserva o espaço do teclado e rola até o campo em que a pessoa digita.
 */
export function useKeyboardSpace() {
  const root = useRef<ComponentRef<typeof View>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const [space, setSpace] = useState(0);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      const top = e.endCoordinates.screenY;
      root.current?.measureInWindow((_x, y, _w, h) => setSpace(keyboardOverlap(y, h, top)));
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setSpace(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);

  /** A área de rolagem mudou de tamanho: com o teclado aberto, o campo precisa aparecer. */
  const onLayout = useCallback(() => {
    if (space === 0) return;
    requestAnimationFrame(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const list = scroll.current;
      if (!input || !list) return;
      list.getNativeScrollRef()?.measureInWindow((_lx, listY, _lw, listH) => {
        input.measureInWindow((_x, y, _w, h) => {
          const by = scrollToField({ y, height: h }, { y: listY, height: listH });
          if (by > 0) list.scrollTo({ y: offset.current + by, animated: true });
        });
      });
    });
  }, [space]);

  return { root, scroll, space, onScroll, onLayout };
}
