/**
 * Tokens do design system do RaioX Motor.
 * Tema claro e escuro (segue o celular). Identidade minimalista aprovada em 23/12: marinho, branco e coral, sem degradê. Estados sempre com ícone + texto + cor.
 * Pares de contraste verificados em __tests__/design-system/contrast.test.ts.
 */

import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

export const lightColors = {
  background: '#F5F6FB',
  surface: '#FFFFFF',
  surfaceMuted: '#ECEEF8',
  border: '#D5D9EE',

  text: '#0E1235',
  textSecondary: '#474C74',
  textOnPrimary: '#FFFFFF',

  /** Fundo dos botões principais (texto branco por cima). */
  primary: '#1A2070',
  primaryPressed: '#0E1235',
  primarySoft: '#E4E7F7',
  /** Coral escuro para texto, ícone e borda sobre fundo e cartão (links, botões secundários). */
  accent: '#C2263C',
  /** Degradê do cartão de destaque do Início; texto branco ou `onPrimarySoft` por cima. */
  heroStart: '#1A2070',
  heroEnd: '#0E1235',
  /** Texto secundário sobre o marinho (contraste verificado nas duas pontas do degradê). */
  onPrimarySoft: '#D9DBFF',
  /** Brilho dos cartões de destaque. */
  glow: '#1A2070',
  /** Luz difusa no topo das telas (por cima do `background`). */
  backdrop: 'radial-gradient(circle at 50% 0%, #F5F6FB 0%, #F5F6FB 100%)',

  focus: '#C2263C',
  /** Ciano técnico: dados ao vivo e gráficos. */
  telemetry: '#0E7490',
};

export type Palette = Record<keyof typeof lightColors, string>;

/**
 * Tema escuro (o visual principal da marca, estilo das 4 telas aprovado em 21/12): azul-marinho
 * com brilho no topo, cartões azul-índigo translúcidos e destaque coral.
 */
export const darkColors: Palette = {
  background: '#0E1235',
  surface: '#20266B',
  surfaceMuted: '#272E7E',
  border: '#2F3685',

  text: '#F3F4FF',
  textSecondary: '#9AA1DA',
  textOnPrimary: '#FFFFFF',

  /** Coral do botão principal (o botão grande usa `ctaGradient`). */
  primary: '#F2475C',
  primaryPressed: '#E0435A',
  primarySoft: '#3B2A5E',
  accent: '#FF7A7C',
  heroStart: '#2A2F86',
  heroEnd: '#3B1D5C',
  onPrimarySoft: '#D9DBFF',
  glow: '#FF5A66',
  backdrop: 'radial-gradient(ellipse at 50% 22%, #181D55 0%, #0E1235 78%)',

  focus: '#FF8A65',
  telemetry: '#62D6FF',
};

/** Coral da marca, na linha do símbolo. */
export const brandCoral = '#FF5A66';
/** O mesmo coral, liso: botão "Verificar meu carro" e arco dos medidores. */
export const ctaGradient = 'linear-gradient(90deg, #FF5A66 0%, #FF5A66 100%)';
export const arcStart = '#FF5A66';
export const arcEnd = '#FF5A66';
/** Fundo da barra de abas (um tom abaixo do fundo). */
export const tabBarColor = '#11154A';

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
  ok: { background: '#243D79', foreground: '#3EE0A8', icon: 'checkmark-circle' },
  attention: { background: '#3E3B6B', foreground: '#FFC266', icon: 'alert-circle' },
  serious: { background: '#3E316F', foreground: '#FF8290', icon: 'warning' },
  neutral: { background: '#2A3078', foreground: '#CBD0F5', icon: 'help-circle' },
  info: { background: '#253B7D', foreground: '#62D6FF', icon: 'information-circle' },
  simulated: { background: '#33307F', foreground: '#B59BFF', icon: 'flask' },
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
  md: 18,
  lg: 20,
  pill: 999,
} as const;

/**
 * Fontes (ambas OFL-1.1, embutidas pelo plugin do expo-font como família XML no Android):
 * - Exo 2 ("Exo2"): texto e números; `fontWeight` escolhe o arquivo (400, 600 ou 700).
 * - Michroma: títulos de tela e de seção, sempre em maiúsculas e com espaçamento largo.
 * Tamanhos em pontos; o sistema multiplica pela escala de fonte do aparelho. Números de dados
 * usam dígitos tabulares para não "pular" quando o valor muda. Sem o build nativo novo, cai na
 * fonte do sistema.
 */
export const brandFont = 'Exo2';
export const displayFont = 'Michroma';

const tabular = ['tabular-nums'] as 'tabular-nums'[];

export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700', fontFamily: brandFont },
  title: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '400',
    fontFamily: displayFont,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  /** Título de seção ("O QUE DÁ PRA FAZER"). */
  section: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
    fontFamily: displayFont,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  subtitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', fontFamily: brandFont },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400', fontFamily: brandFont },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600', fontFamily: brandFont },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400', fontFamily: brandFont },
  /** Rótulo curto de bloco de dado (ex.: "Bateria"). */
  label: { fontSize: 13, lineHeight: 17, fontWeight: '600', fontFamily: brandFont },
  /** Número de dado (ex.: "14,1"). */
  metric: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '600',
    fontFamily: brandFont,
    fontVariant: tabular,
  },
  /** Número central de instrumento (ex.: rotação no conta-giros). */
  hero: {
    fontSize: 48,
    lineHeight: 56,
    fontWeight: '600',
    fontFamily: brandFont,
    fontVariant: tabular,
  },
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
