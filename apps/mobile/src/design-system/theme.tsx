import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

import { darkTheme, lightTheme, type Theme } from './tokens';

const ThemeContext = createContext<Theme>(lightTheme);

/** Segue o tema do celular (claro ou escuro). `scheme` existe para testes. */
export function ThemeProvider({
  children,
  scheme,
}: {
  children: ReactNode;
  scheme?: 'light' | 'dark';
}) {
  const system = useColorScheme();
  const chosen = scheme ?? (system === 'dark' ? 'dark' : 'light');
  return (
    <ThemeContext.Provider value={chosen === 'dark' ? darkTheme : lightTheme}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Estilos que dependem do tema. Cada tema gera a folha de estilos uma vez só.
 * Uso: `const useStyles = makeStyles(({ colors }) => ({ ... }))` e, no componente,
 * `const styles = useStyles();`.
 */
/** O mesmo tipo de objeto que o `StyleSheet.create` aceita. */
type Styles = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<T extends Styles>(
  factory: (theme: Theme) => T & Styles,
): () => Readonly<T> {
  const cache = new Map<Theme, Readonly<T>>();
  return function useStyles() {
    const theme = useTheme();
    const cached = cache.get(theme);
    if (cached) return cached;
    const styles = StyleSheet.create(factory(theme));
    cache.set(theme, styles);
    return styles;
  };
}
