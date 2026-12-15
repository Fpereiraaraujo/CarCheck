import { Text, type TextProps } from 'react-native';

import { useTheme } from '../theme';
import { typography, type TypographyVariant } from '../tokens';

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: string;
}

/** Texto padrão: respeita a escala de fonte do sistema (allowFontScaling fica ligado). */
export function AppText({ variant = 'body', color, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  return <Text {...rest} style={[typography[variant], { color: color ?? colors.text }, style]} />;
}
