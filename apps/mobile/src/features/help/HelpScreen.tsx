import { View } from 'react-native';

import { catalogStats } from '@/catalog/catalog';
import { useCatalog } from '@/catalog/store';
import { copy } from '@/copy/pt-BR';
import { AppText, Card, Screen } from '@/design-system/components';
import { spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useGoBack } from '../shared/navigation';

export function HelpScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  return (
    <Screen title={copy.help.title} onBack={goBack} testID="help-screen">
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
