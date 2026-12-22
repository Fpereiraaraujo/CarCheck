import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Tela em foco e app aberto. Fora disso o desenho para, para não gastar bateria. */
export function useScreenActive(): boolean {
  const [focused, setFocused] = useState(true);
  const [open, setOpen] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setOpen(s === 'active'));
    return () => sub.remove();
  }, []);
  return focused && open;
}
