import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { searchByName } from '@/catalog/catalog';
import { copy } from '@/copy/pt-BR';
import { AppText, RowList, TextField } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing, touch } from '@/design-system/tokens';

/** Quantos itens desenhar de uma vez; o resto aparece digitando (listas longas, celular simples). */
export const MAX_VISIBLE = 60;

export interface Option {
  id: string;
  label: string;
  detail?: string;
  leading?: ReactNode;
}

/** Lista pesquisável: campo de busca (sem acento, em qualquer ordem) e linhas tocáveis. */
export function OptionList({
  options,
  searchLabel,
  selectedId,
  onSelect,
  initialQuery = '',
  testID,
}: {
  options: readonly Option[];
  searchLabel?: string;
  selectedId?: string | null;
  onSelect: (id: string) => void;
  /** Busca já preenchida, quando se sabe o que a pessoa procura. Ela pode apagar. */
  initialQuery?: string;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [query, setQuery] = useState(initialQuery);
  const hits = useMemo(() => searchByName(options, query, (o) => o.label), [options, query]);
  const shown = hits.slice(0, MAX_VISIBLE);
  return (
    <View style={styles.wrapper}>
      {searchLabel ? (
        <TextField
          label={searchLabel}
          hint={copy.vehicleSetup.searchHint}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          testID={`${testID}-search`}
        />
      ) : null}
      {shown.length > 0 ? (
        <RowList inset={shown[0]?.leading ? 68 : 16}>
          {shown.map((o) => {
            const selected = o.id === selectedId;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={o.detail ? `${o.label}. ${o.detail}` : o.label}
                onPress={() => onSelect(o.id)}
                testID={`${testID}-${o.id}`}
                style={({ pressed }) => [
                  styles.row,
                  selected && styles.selected,
                  pressed && styles.pressed,
                ]}
              >
                {o.leading}
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{o.label}</AppText>
                  {o.detail ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {o.detail}
                    </AppText>
                  ) : null}
                </View>
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'chevron-forward'}
                  size={20}
                  color={selected ? colors.accent : colors.textSecondary}
                  importantForAccessibility="no"
                />
              </Pressable>
            );
          })}
        </RowList>
      ) : null}
      {hits.length === 0 ? (
        <AppText color={colors.textSecondary} testID={`${testID}-empty`}>
          {copy.vehicleSetup.noResults}
        </AppText>
      ) : null}
      {hits.length > shown.length ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.vehicleSetup.tooMany(shown.length, hits.length)}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  wrapper: { gap: spacing.sm },
  row: {
    minHeight: touch.buttonHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selected: { backgroundColor: colors.primarySoft },
  pressed: { backgroundColor: colors.surfaceMuted },
  flex: { flex: 1, gap: 2 },
}));
