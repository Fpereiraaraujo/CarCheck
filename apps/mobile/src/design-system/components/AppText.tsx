import { Text, type TextProps } from 'react-native';

import { colors, typography, type TypographyVariant } from '../tokens';

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: string;
}

/** Texto padrão: respeita a escala de fonte do sistema (allowFontScaling fica ligado). */
export function AppText({ variant = 'body', color = colors.text, style, ...rest }: AppTextProps) {
  return <Text {...rest} style={[typography[variant], { color }, style]} />;
}
