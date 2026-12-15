/**
 * Tokens do design system do CarCheck (M1).
 * Tema claro e escuro (segue o celular). Identidade roxo-índigo (substitui o azul da D7, pedido do Fernando em 15/12), estados sempre com ícone + texto + cor.
 * Pares de contraste verificados em __tests__/design-system/contrast.test.ts.
 */

import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

export const lightColors = {
  background: '#F6F5FF',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEDFB',
  border: '#DCD8F5',

  text: '#14112B',
  textSecondary: '#4E4A6B',
  textOnPrimary: '#FFFFFF',

  /** Fundo dos botões principais (texto branco por cima). */
  primary: '#5B3DF5',
  primaryPressed: '#4A2DE0',
  primarySoft: '#EAE5FF',
  /** Roxo para texto, ícone e borda sobre fundo e cartão (links, botões secundários). */
  accent: '#5235E8',
  /** Degradê do cartão de destaque do Início; texto branco ou `onPrimarySoft` por cima. */
  heroStart: '#5B3DF5',
  heroEnd: '#3A1FB8',
  /** Texto secundário sobre o roxo (contraste verificado nas duas pontas do degradê). */
  onPrimarySoft: '#E4DEFF',
  /** Brilho dos cartões de destaque. */
  glow: '#5B3DF5',
  /** Luz difusa no topo das telas (por cima do `background`). */
  backdrop: 'radial-gradient(circle at 50% 0%, #E4DCFF 0%, #F6F5FF 55%)',

  focus: '#5235E8',
};

export type Palette = Record<keyof typeof lightColors, string>;

/**
 * Tema escuro (o visual principal da marca): fundo índigo profundo, botões roxos com texto
 * branco e `accent` lilás para texto e ícones sobre o fundo.
 */
export const darkColors: Palette = {
  background: '#0A0B1E',
  surface: '#141633',
  surfaceMuted: '#1D2048',
  border: '#2E2F66',

  text: '#F5F5FF',
  textSecondary: '#B3B5D6',
  textOnPrimary: '#FFFFFF',

  primary: '#6D4AFF',
  primaryPressed: '#5A38F0',
  primarySoft: '#2A2370',
  accent: '#A594FF',
  heroStart: '#5B3DF5',
  heroEnd: '#3A1FB8',
  onPrimarySoft: '#E4DEFF',
  glow: '#7C5CFF',
  backdrop: 'radial-gradient(circle at 50% 0%, #2B2180 0%, #0A0B1E 60%)',

  focus: '#A594FF',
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
  ok: { background: '#0E2E25', foreground: '#6EE7B7', icon: 'checkmark-circle' },
  attention: { background: '#33260A', foreground: '#FCD34D', icon: 'alert-circle' },
  serious: { background: '#3A1420', foreground: '#FDA4AF', icon: 'warning' },
  neutral: { background: '#24264D', foreground: '#E4E5F5', icon: 'help-circle' },
  info: { background: '#18244F', foreground: '#A5B8FF', icon: 'information-circle' },
  simulated: { background: '#2E1F5E', foreground: '#DDD6FE', icon: 'flask' },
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
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
} as const;

/** Tamanhos em pontos; o sistema multiplica pela escala de fonte do aparelho. */
/**
 * Fonte de marca (Sora, OFL-1.1) embutida no build pelo plugin do expo-font
 * como família XML no Android: `fontWeight` escolhe o arquivo certo (600, 700
 * ou 800). Sem o build nativo novo, o Android cai na fonte do sistema.
 */
export const brandFont = 'Sora';

export const typography = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: '800', fontFamily: brandFont },
  title: { fontSize: 22, lineHeight: 29, fontWeight: '700', fontFamily: brandFont },
  subtitle: { fontSize: 18, lineHeight: 25, fontWeight: '700', fontFamily: brandFont },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  bodyStrong: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  caption: { fontSize: 14, lineHeight: 19, fontWeight: '400' },
  /** Rótulo curto de bloco de dado (ex.: "Bateria"). */
  label: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
  /** Número em destaque (ex.: "14,1 V"). */
  metric: { fontSize: 24, lineHeight: 31, fontWeight: '800', fontFamily: brandFont },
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
