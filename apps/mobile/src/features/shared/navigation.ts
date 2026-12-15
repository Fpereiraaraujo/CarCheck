import { useRouter } from 'expo-router';
import { useCallback } from 'react';

/** Volta uma tela; se não houver histórico (link direto), vai para o início. */
export function useGoBack(): () => void {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);
}
