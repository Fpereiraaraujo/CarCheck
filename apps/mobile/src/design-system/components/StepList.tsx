import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';

import { spacing, type Theme } from '../tokens';
import { makeStyles, useTheme } from '../theme';
import { AppText } from './AppText';

export type StepState = 'done' | 'current' | 'pending';

export interface StepItem {
  label: string;
  state: StepState;
}

const markers = ({
  colors,
  statusPalette,
}: Theme): Record<
  StepState,
  { icon: keyof typeof Ionicons.glyphMap; color: string; background: string }
> => ({
  done: {
    icon: 'checkmark',
    color: statusPalette.ok.foreground,
    background: statusPalette.ok.background,
  },
  current: { icon: 'ellipsis-horizontal', color: colors.primary, background: colors.primarySoft },
  pending: {
    icon: 'ellipse-outline',
    color: colors.textSecondary,
    background: colors.surfaceMuted,
  },
});

const stateText: Record<StepState, string> = {
  done: copy.connection.stepDone,
  current: copy.connection.stepCurrent,
  pending: copy.connection.stepPending,
};

/** Lista de etapas da conexão: cada etapa diz em texto se está concluída, em andamento ou aguardando. */
export function StepList({ steps }: { steps: StepItem[] }) {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useStyles();
  const marker = markers(theme);
  return (
    <View style={styles.list}>
      {steps.map((step) => {
        const m = marker[step.state];
        return (
          <View
            key={step.label}
            accessible
            accessibilityLabel={`${step.label}: ${stateText[step.state]}`}
            style={styles.row}
            testID={`step-${step.state}`}
          >
            <View style={[styles.marker, { backgroundColor: m.background }]}>
              <Ionicons name={m.icon} size={22} color={m.color} />
            </View>
            <View style={styles.text}>
              <AppText
                variant={step.state === 'current' ? 'bodyStrong' : 'body'}
                color={step.state === 'pending' ? colors.textSecondary : colors.text}
              >
                {step.label}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {stateText[step.state]}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  list: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  marker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
}));
