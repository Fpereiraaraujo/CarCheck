import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen } from '@/design-system/components';
import { spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useDemoScenario } from '@/obd/ObdProvider';

export function HelpScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const demo = useDemoScenario();
  return (
    <Screen title={copy.help.title} inTabs testID="help-screen">
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.help.guideTitle}
        </AppText>
        {copy.help.guide.map((line, index) => (
          <View key={line} style={styles.step}>
            <AppText variant="bodyStrong" color={colors.primary}>{`${index + 1}.`}</AppText>
            <AppText style={styles.flex}>{line}</AppText>
          </View>
        ))}
      </Card>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.help.scannerTitle}
        </AppText>
        <AppText color={colors.textSecondary}>{copy.help.scannerBody}</AppText>
      </Card>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.help.glossaryTitle}
        </AppText>
        {copy.help.glossary.map((item) => (
          <View key={item.term} style={styles.term}>
            <AppText variant="bodyStrong">{item.term}</AppText>
            <AppText color={colors.textSecondary}>{item.meaning}</AppText>
          </View>
        ))}
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.help.glossaryNote}
        </AppText>
      </Card>

      <AppText variant="subtitle" accessibilityRole="header">
        {copy.help.faqTitle}
      </AppText>
      {copy.help.items.map((item) => (
        <Card key={item.q}>
          <AppText variant="bodyStrong" accessibilityRole="header">
            {item.q}
          </AppText>
          <AppText color={colors.textSecondary}>{item.a}</AppText>
        </Card>
      ))}
      {demo ? (
        <Button
          label={copy.help.devScenarios}
          variant="secondary"
          onPress={() => router.push('/dev-cenarios')}
        />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  step: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  term: { gap: spacing.xs, paddingTop: spacing.sm },
}));
