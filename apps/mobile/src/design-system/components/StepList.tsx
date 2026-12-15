import { StyleSheet, View } from 'react-native';

import { copy } from '@/copy/pt-BR';

import { colors, spacing, statusPalette } from '../tokens';
import { AppText } from './AppText';

export type StepState = 'done' | 'current' | 'pending';

export interface StepItem {
  label: string;
  state: StepState;
}

const marker: Record<StepState, { icon: string; color: string; background: string }> = {
  done: {
    icon: '✓',
    color: statusPalette.ok.foreground,
    background: statusPalette.ok.background,
  },
  current: { icon: '…', color: colors.primary, background: colors.primarySoft },
  pending: { icon: '○', color: colors.textSecondary, background: colors.surfaceMuted },
};

const stateText: Record<StepState, string> = {
  done: copy.connection.stepDone,
  current: copy.connection.stepCurrent,
  pending: copy.connection.stepPending,
};

/** Lista de etapas da conexão: cada etapa diz em texto se está concluída, em andamento ou aguardando. */
export function StepList({ steps }: { steps: StepItem[] }) {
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
              <AppText variant="bodyStrong" color={m.color}>
                {m.icon}
              </AppText>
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

const styles = StyleSheet.create({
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
});
