import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { makeStyles, useTheme } from '@/design-system/theme';
import { touch } from '@/design-system/tokens';

import { BellButton } from '../alerts/BellButton';

/** Conversa com a IA e sino de alertas: o canto esquerdo das abas (estilo de 21/12). */
export function HeaderIcons({ testID = 'header-ai' }: { testID?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.home.askAi}
        onPress={() => router.navigate('/ia')}
        hitSlop={6}
        style={styles.icon}
        testID={testID}
      >
        <Ionicons name="chatbubble-ellipses-outline" size={24} color={colors.textSecondary} />
      </Pressable>
      <BellButton />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  icon: { width: 40, height: touch.minSize, alignItems: 'center', justifyContent: 'center' },
}));
