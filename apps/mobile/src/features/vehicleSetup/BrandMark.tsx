import { Image, View } from 'react-native';

import { brandLogos } from '@/catalog/brandLogos';
import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';

/** Iniciais da marca: "Kia" → "KI", "Land Rover" → "LR", "Mercedes-Benz" → "MB". */
export function brandInitials(name: string): string {
  const words = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[\s\-/]+/)
    .filter(Boolean);
  if (words.length >= 2) return `${words[0]![0]}${words[1]![0]}`.toUpperCase();
  return (words[0] ?? '?').slice(0, 2).toUpperCase();
}

/**
 * Selo da marca. Usa o logotipo só se ele estiver em `brandLogos` (autorizado); senão, as
 * iniciais num círculo roxo. Nunca baixa logotipo da internet.
 */
export function BrandMark({
  name,
  logo = null,
  size = 44,
  testID,
}: {
  name: string;
  logo?: string | null;
  size?: number;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const source = logo ? brandLogos[logo] : undefined;
  const box = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View
      style={[styles.mark, box]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={copy.vehicleSetup.makeLogo(name)}
      testID={testID}
    >
      {source ? (
        <Image
          source={source}
          style={{ width: size * 0.7, height: size * 0.7 }}
          resizeMode="contain"
        />
      ) : (
        <AppText
          variant="bodyStrong"
          color={colors.accent}
          style={{ fontSize: Math.round(size * 0.36) }}
          importantForAccessibility="no"
        >
          {brandInitials(name)}
        </AppText>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  mark: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
}));
