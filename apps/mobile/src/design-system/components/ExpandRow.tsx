import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '../theme';
import { spacing } from '../tokens';
import { AppText } from './AppText';

/** Linha de RowList que abre a explicação ao tocar. Só para apoio: aviso de segurança fica à vista. */
export function ExpandRow({
  title,
  children,
  testID,
}: {
  title: string;
  /** Texto ou conteúdo que aparece aberto. */
  children: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        testID={testID}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <AppText variant="bodyStrong" style={styles.title}>
          {title}
        </AppText>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.textSecondary}
          importantForAccessibility="no"
        />
      </Pressable>
      {open ? (
        <View style={styles.body}>
          {typeof children === 'string' ? (
            <AppText color={colors.textSecondary}>{children}</AppText>
          ) : (
            children
          )}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  head: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  title: { flex: 1 },
  body: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
}));
