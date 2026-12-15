import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen } from '@/design-system/components';
import { radius, spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { preferences } from '@/preferences/preferences';

type IconName = keyof typeof Ionicons.glyphMap;

/** Primeira abertura: o que o app faz, o que não faz e como usar com segurança. */
export function OnboardingScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const done = () => {
    preferences().set('onboarding.done', '1');
    router.replace('/');
  };
  return (
    <Screen
      title={copy.onboarding.title}
      testID="onboarding-screen"
      footer={<Button label={copy.onboarding.start} onPress={done} />}
    >
      <AppText color={colors.textSecondary}>{copy.onboarding.intro}</AppText>
      {copy.onboarding.items.map((item) => (
        <Card key={item.title}>
          <View style={styles.row}>
            <View style={styles.icon}>
              <Ionicons name={item.icon as IconName} size={26} color={colors.primary} />
            </View>
            <View style={styles.text}>
              <AppText variant="subtitle" accessibilityRole="header">
                {item.title}
              </AppText>
              <AppText color={colors.textSecondary}>{item.body}</AppText>
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  text: { flex: 1, gap: spacing.xs },
}));
