import { View } from 'react-native';

import { catalogStats } from '@/catalog/catalog';
import { useCatalog } from '@/catalog/store';
import { copy } from '@/copy/pt-BR';
import { AppText, Card, Screen, ExpandRow, RowList } from '@/design-system/components';
import { spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import { useGoBack } from '../shared/navigation';

export function HelpScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  return (
    <Screen title={copy.help.title} onBack={goBack} testID="help-screen">
      <AppText variant="section" accessibilityRole="header">
        {copy.help.guideTitle}
      </AppText>
      <View style={styles.guide}>
        {copy.help.guide.map((line, index) => (
          <View key={line} style={styles.step}>
            <AppText variant="subtitle" color={colors.accent} style={styles.number}>
              {index + 1}
            </AppText>
            <AppText style={styles.flex}>{line}</AppText>
          </View>
        ))}
      </View>

      <RowList inset={16}>
        <ExpandRow title={copy.help.scannerTitle}>{copy.help.scannerBody}</ExpandRow>
        {copy.help.items.map((item) => (
          <ExpandRow key={item.q} title={item.q}>
            {item.a}
          </ExpandRow>
        ))}
      </RowList>

      <AppText variant="section" accessibilityRole="header">
        {copy.help.glossaryTitle}
      </AppText>
      <RowList inset={16}>
        {copy.help.glossary.map((item) => (
          <ExpandRow key={item.term} title={item.term}>
            {item.meaning}
          </ExpandRow>
        ))}
      </RowList>
      <AppText variant="caption" color={colors.textSecondary}>
        {copy.help.glossaryNote}
      </AppText>
      <CatalogCard />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  guide: { gap: spacing.md },
  step: { flexDirection: 'row', gap: spacing.md },
  number: { width: 16 },
  flex: { flex: 1 },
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
