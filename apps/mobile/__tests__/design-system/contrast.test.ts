import { contrastRatio } from '@/design-system/contrast';
import { darkTheme, lightTheme } from '@/design-system/tokens';

/** WCAG AA para texto normal: 4,5:1. */
const AA = 4.5;
/**
 * WCAG AA para texto grande (a partir de 14 pt em negrito): 3:1. Vale só para o rótulo do botão
 * principal, que tem 19 pt em negrito (Button.tsx) sobre o coral do estilo de 21/12.
 */
const AA_LARGE = 3;
const LARGE_TEXT = new Set(['botão primário', 'botão primário pressionado']);

describe.each([
  ['claro', lightTheme],
  ['escuro', darkTheme],
] as const)('contraste das cores no tema %s (WCAG AA)', (_tema, { colors, statusPalette }) => {
  const pairs: [string, string, string][] = [
    ['texto sobre fundo', colors.text, colors.background],
    ['texto sobre cartão', colors.text, colors.surface],
    ['texto secundário sobre fundo', colors.textSecondary, colors.background],
    ['texto secundário sobre cartão', colors.textSecondary, colors.surface],
    ['texto secundário sobre fundo suave', colors.textSecondary, colors.surfaceMuted],
    ['botão primário', colors.textOnPrimary, colors.primary],
    ['botão primário pressionado', colors.textOnPrimary, colors.primaryPressed],
    ['link/botão secundário sobre cartão', colors.accent, colors.surface],
    ['link sobre fundo', colors.accent, colors.background],
    ['destaque sobre fundo suave', colors.accent, colors.surfaceMuted],
    ['botão secundário pressionado', colors.accent, colors.primarySoft],
    ['texto sobre fundo suave', colors.text, colors.surfaceMuted],
    ['título sobre o degradê (início)', colors.textOnPrimary, colors.heroStart],
    ['título sobre o degradê (fim)', colors.textOnPrimary, colors.heroEnd],
    ['subtítulo sobre o degradê (início)', colors.onPrimarySoft, colors.heroStart],
    ['subtítulo sobre o degradê (fim)', colors.onPrimarySoft, colors.heroEnd],
    ['botão branco sobre o degradê', colors.heroEnd, '#FFFFFF'],
    ['botão branco pressionado', colors.heroEnd, '#EAE5FF'],
    ['erro/destaque em campo', colors.accent, colors.surface],
    ...Object.entries(statusPalette).map(
      ([tone, p]) => [`selo ${tone}`, p.foreground, p.background] as [string, string, string],
    ),
  ];

  it.each(pairs)('%s tem o contraste mínimo da WCAG AA', (name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(LARGE_TEXT.has(name) ? AA_LARGE : AA);
  });

  it('calcula valores conhecidos', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('cada estado tem ícone próprio (não depende só da cor)', () => {
    const icons = Object.values(statusPalette).map((p) => p.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });
});
