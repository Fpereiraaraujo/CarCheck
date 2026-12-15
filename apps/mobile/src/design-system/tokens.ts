/**
 * Tokens do design system do CarCheck (M1).
 * Tema claro e escuro (segue o celular), azul como cor de ação (decisão D7), estados sempre com ícone + texto + cor.
 * Pares de contraste verificados em __tests__/design-system/contrast.test.ts.
 */

import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

export const lightColors = {
  background: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF2F6',
  border: '#D5DCE4',

  text: '#111827',
  textSecondary: '#4B5563',
  textOnPrimary: '#FFFFFF',

  primary: '#1D4ED8',
  primaryPressed: '#1E40AF',
  primarySoft: '#DBEAFE',
  /** Texto secundário sobre o azul principal (contraste verificado). */
  onPrimarySoft: '#DBEAFE',

  focus: '#1D4ED8',
};

export type Palette = Record<keyof typeof lightColors, string>;

/**
 * Tema escuro: o azul de ação fica mais claro e o texto sobre ele fica escuro, para manter
 * o contraste AA dos dois lados (botão e link).
 */
export const darkColors: Palette = {
  background: '#0B1220',
  surface: '#131C2E',
  surfaceMuted: '#1C2740',
  border: '#2C3A57',

  text: '#F3F4F6',
  textSecondary: '#AAB4C5',
  textOnPrimary: '#0B1220',

  primary: '#60A5FA',
  primaryPressed: '#93C5FD',
  primarySoft: '#1E3A5F',
  onPrimarySoft: '#172554',

  focus: '#93C5FD',
};

export type IconName = ComponentProps<typeof Ionicons>['name'];

export interface StatusStyle {
  background: string;
  foreground: string;
  icon: IconName;
}

export type StatusTone = 'ok' | 'attention' | 'serious' | 'neutral' | 'info' | 'simulated';

/**
 * Cada estado tem cor de fundo, cor de texto/ícone, ícone (Ionicons) e rótulo próprio.
 * Os ícones são diferentes entre si: o estado nunca depende só da cor.
 */
export const lightStatus: Record<StatusTone, StatusStyle> = {
  ok: { background: '#DCFCE7', foreground: '#14532D', icon: 'checkmark-circle' },
  attention: { background: '#FEF3C7', foreground: '#78350F', icon: 'alert-circle' },
  serious: { background: '#FEE2E2', foreground: '#7F1D1D', icon: 'warning' },
  neutral: { background: '#E5E7EB', foreground: '#1F2937', icon: 'help-circle' },
  info: { background: '#DBEAFE', foreground: '#1E3A8A', icon: 'information-circle' },
  simulated: { background: '#EDE9FE', foreground: '#3B0764', icon: 'flask' },
};

export const darkStatus: Record<StatusTone, StatusStyle> = {
  ok: { background: '#0F2E1C', foreground: '#86EFAC', icon: 'checkmark-circle' },
  attention: { background: '#33250A', foreground: '#FCD34D', icon: 'alert-circle' },
  serious: { background: '#3A1414', foreground: '#FCA5A5', icon: 'warning' },
  neutral: { background: '#273244', foreground: '#E5E7EB', icon: 'help-circle' },
  info: { background: '#13274A', foreground: '#93C5FD', icon: 'information-circle' },
  simulated: { background: '#2A1B4D', foreground: '#DDD6FE', icon: 'flask' },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 16,
  lg: 24,
  pill: 999,
} as const;

/** Tamanhos em pontos; o sistema multiplica pela escala de fonte do aparelho. */
export const typography = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: '700' },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700' },
  subtitle: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  body: { fontSize: 18, lineHeight: 26, fontWeight: '400' },
  bodyStrong: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
  caption: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
} as const;

export type TypographyVariant = keyof typeof typography;

export interface CardShadow {
  shadowColor: string;
  shadowOpacity: number;
  shadowRadius: number;
  shadowOffset: { width: number; height: number };
  elevation: number;
}

const lightShadows: { card: CardShadow } = {
  card: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
};

/** Área mínima de toque (Android recomenda 48 dp). Usamos 56 para os botões principais. */
export const touch = {
  minSize: 48,
  buttonHeight: 56,
} as const;

/** Em fundo escuro a sombra quase não aparece; a borda do cartão faz a separação. */
const darkShadows: { card: CardShadow } = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
};

export interface Theme {
  scheme: 'light' | 'dark';
  colors: Palette;
  statusPalette: Record<StatusTone, StatusStyle>;
  shadows: { card: CardShadow };
}

export const lightTheme: Theme = {
  scheme: 'light',
  colors: lightColors,
  statusPalette: lightStatus,
  shadows: lightShadows,
};

export const darkTheme: Theme = {
  scheme: 'dark',
  colors: darkColors,
  statusPalette: darkStatus,
  shadows: darkShadows,
};
