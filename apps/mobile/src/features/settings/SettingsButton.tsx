import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { makeStyles, useTheme } from '@/design-system/theme';
import { touch } from '@/design-system/tokens';

/** Engrenagem do cabeçalho: abre os Ajustes (tema, scanner, avisos e ajuda). */
export function SettingsButton({ testID = 'open-settings' }: { testID?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push('/ajustes')}
      accessibilityRole="button"
      accessibilityLabel={copy.settings.open}
      testID={testID}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Ionicons name="settings-outline" size={22} color={colors.text} />
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  button: {
    width: touch.minSize,
    height: touch.minSize,
    borderRadius: touch.minSize / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
}));
