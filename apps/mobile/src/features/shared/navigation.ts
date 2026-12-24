import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/** Volta uma tela; se não houver histórico (link direto), vai para o início. */
export function useGoBack(): () => void {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);
}

/**
 * Voltar do Android (botão ou gesto) dentro de uma tela com passos: faz o mesmo que a seta da
 * tela. Sem isto o sistema fecha a tela inteira e a pessoa perde o que já escolheu.
 * `handler` devolve true quando tratou; false deixa o sistema fechar a tela.
 */
export function useSystemBack(handler: () => boolean): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => latest.current());
      return () => sub.remove();
    }, []),
  );
}
