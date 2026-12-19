import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { catalogStats } from '@/catalog/catalog';
import { useCatalog } from '@/catalog/store';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, ChoiceChips, Screen } from '@/design-system/components';
import { APPEARANCES, setAppearance, useAppearance } from '@/preferences/appearance';
import { spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useDemoScenario } from '@/obd/ObdProvider';
import { useGoBack } from '../shared/navigation';

export function HelpScreen() {
  const appearance = useAppearance();
  const { colors } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  const router = useRouter();
  const demo = useDemoScenario();
  return (
    <Screen title={copy.help.title} onBack={goBack} testID="help-screen">
      <Card>
        <ChoiceChips
          label={copy.help.appearanceTitle}
          options={APPEARANCES.map((a) => ({ value: a, label: copy.help.appearances[a] }))}
          value={appearance}
          onChange={(a) => a && setAppearance(a)}
          testID="appearance"
        />
      </Card>
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.help.guideTitle}
        </AppText>
        {copy.help.guide.map((line, index) => (
          <View key={line} style={styles.step}>
            <AppText variant="bodyStrong" color={colors.accent}>{`${index + 1}.`}</AppText>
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

      <Card testID="help-scanner-test">
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.scannerTest.helpTitle}
        </AppText>
        <AppText color={colors.textSecondary}>{copy.scannerTest.helpBody}</AppText>
        <Button
          label={copy.scannerTest.openFromHelp}
          variant="secondary"
          icon="pulse-outline"
          onPress={() => router.push('/teste-scanner')}
          testID="help-open-scanner-test"
        />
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
      <CatalogCard />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  step: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  term: { gap: spacing.xs, paddingTop: spacing.sm },
}));

/** Qual catálogo de veículos está no celular, de onde veio e de quando. */
function CatalogCard() {
  const { colors } = useTheme();
  const pack = useCatalog();
  const c = copy.catalogInfo;
  const stats = catalogStats(pack);
  const source = pack.sources[0];
  return (
    <Card testID="help-catalog">
      <AppText variant="subtitle" accessibilityRole="header">
        {c.title}
      </AppText>
      {stats.makes === 0 ? (
        <AppText color={colors.textSecondary}>{c.none}</AppText>
      ) : (
        <>
          <AppText>{c.summary(stats.makes, stats.models, stats.versions)}</AppText>
          {source ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {copy.vehicleSetup.sourceLine(source.name, source.retrievedAt)}
            </AppText>
          ) : null}
          <AppText variant="caption" color={colors.textSecondary}>
            {c.version(pack.version)}
          </AppText>
        </>
      )}
    </Card>
  );
}
