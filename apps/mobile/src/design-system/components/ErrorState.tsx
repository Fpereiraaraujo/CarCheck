import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { copy, type ProblemSituation } from '@/copy/pt-BR';

import { spacing } from '../tokens';
import { makeStyles, useTheme } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { Card } from './Card';

export interface ErrorStateProps {
  situation: ProblemSituation;
  onAction: () => void;
  secondary?: { label: string; onPress: () => void };
}

/** Mensagem de problema: o que aconteceu, em linguagem simples, e o que fazer agora. */
export function ErrorState({ situation, onAction, secondary }: ErrorStateProps) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const message = copy.problems[situation];
  const palette = statusPalette.attention;
  return (
    <Card testID={`error-${situation}`}>
      <View style={[styles.icon, { backgroundColor: palette.background }]}>
        <Ionicons name={palette.icon} size={28} color={palette.foreground} />
      </View>
      <AppText variant="subtitle" accessibilityRole="header">
        {message.title}
      </AppText>
      <AppText color={colors.textSecondary}>{message.body}</AppText>
      <View style={styles.actions}>
        <Button label={message.action} onPress={onAction} />
        {secondary ? (
          <Button label={secondary.label} onPress={secondary.onPress} variant="secondary" />
        ) : null}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
}));
