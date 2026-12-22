import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';

import { makeStyles, useTheme } from '../theme';
import { spacing, touch } from '../tokens';
import { AppText } from './AppText';

/**
 * Explicação longa escondida atrás de um "ⓘ" (pedido de 21/12: menos texto na tela). Só para
 * texto de apoio: aviso de segurança, confirmação e consentimento ficam sempre visíveis.
 */
export function MoreInfo({
  text,
  label = copy.common.moreInfo,
  testID,
}: {
  text: string | readonly string[];
  label?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const paragraphs = typeof text === 'string' ? [text] : text;
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        hitSlop={8}
        style={styles.toggle}
        testID={testID}
      >
        <Ionicons
          name={open ? 'information-circle' : 'information-circle-outline'}
          size={18}
          color={colors.accent}
          importantForAccessibility="no"
        />
        <AppText variant="caption" color={colors.accent} style={styles.label}>
          {label}
        </AppText>
      </Pressable>
      {open
        ? paragraphs.map((p) => (
            <AppText key={p} variant="caption" color={colors.textSecondary}>
              {p}
            </AppText>
          ))
        : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { gap: spacing.xs },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    minHeight: touch.minSize - 12,
  },
  label: { fontWeight: '600' },
}));
