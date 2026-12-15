/**
 * Tokens do design system do CarCheck (M1).
 * Fundo claro, azul como cor de ação (decisão D7), estados sempre com ícone + texto + cor.
 * Pares de contraste verificados em __tests__/design-system/contrast.test.ts.
 */

export const colors = {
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
} as const;

/**
 * Cada estado tem cor de fundo, cor de texto/ícone, ícone (Ionicons) e rótulo próprio.
 * Os ícones são diferentes entre si: o estado nunca depende só da cor.
 */
export const statusPalette = {
  ok: { background: '#DCFCE7', foreground: '#14532D', icon: 'checkmark-circle' },
  attention: { background: '#FEF3C7', foreground: '#78350F', icon: 'alert-circle' },
  serious: { background: '#FEE2E2', foreground: '#7F1D1D', icon: 'warning' },
  neutral: { background: '#E5E7EB', foreground: '#1F2937', icon: 'help-circle' },
  info: { background: '#DBEAFE', foreground: '#1E3A8A', icon: 'information-circle' },
  simulated: { background: '#EDE9FE', foreground: '#3B0764', icon: 'flask' },
} as const;

export type StatusTone = keyof typeof statusPalette;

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

export const shadows = {
  card: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;

/** Área mínima de toque (Android recomenda 48 dp). Usamos 56 para os botões principais. */
export const touch = {
  minSize: 48,
  buttonHeight: 56,
} as const;
