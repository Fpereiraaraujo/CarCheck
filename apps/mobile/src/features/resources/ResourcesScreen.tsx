import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, RoundIconButton, Screen } from '@/design-system/components';
import { Appear } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, typography } from '@/design-system/tokens';
import { useGoBack } from '@/features/shared/navigation';

import { ResourceGrid } from './ResourceGrid';
import { matchesResource, RESOURCE_GROUPS } from './resources';

const f = copy.features;

/** "Ver tudo": tudo que o app faz, em grupos de 3 (estilo de 21/12), com busca. */
export function ResourcesScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const groups = RESOURCE_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((r) => matchesResource(r, query)),
  })).filter((g) => g.items.length > 0);
  return (
    <Screen
      title={f.title}
      onBack={goBack}
      headerRight={
        <RoundIconButton
          icon={searching ? 'close' : 'search'}
          label={f.search}
          onPress={() => {
            if (searching) setQuery('');
            setSearching(!searching);
          }}
          testID="resources-search"
        />
      }
      testID="resources-screen"
    >
      {searching ? (
        <TextInput
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder={f.searchPlaceholder}
          placeholderTextColor={colors.textSecondary}
          selectionColor={colors.accent}
          accessibilityLabel={f.search}
          style={styles.search}
          testID="resources-query"
        />
      ) : null}
      {groups.map((g, i) => (
        <Appear key={g.group} index={i} style={styles.group}>
          <AppText variant="section" accessibilityRole="header">
            {f.groups[g.group]}
          </AppText>
          <ResourceGrid items={g.items} testIDPrefix="resource" />
        </Appear>
      ))}
      {groups.length === 0 ? (
        <View>
          <AppText color={colors.textSecondary}>{f.noMatch}</AppText>
        </View>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  group: { gap: spacing.sm + 2 },
  search: {
    ...typography.body,
    color: colors.text,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
}));
