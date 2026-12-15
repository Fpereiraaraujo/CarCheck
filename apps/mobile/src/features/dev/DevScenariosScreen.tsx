import type { ProblemSituation } from '@/copy/pt-BR';
import { Redirect, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Card, Screen } from '@/design-system/components';
import { colors, radius, spacing, touch } from '@/design-system/tokens';
import { DEMO_SCENARIOS } from '@/obd/demo/scenarios';
import { useDemoScenario, useObd } from '@/obd/ObdProvider';

import { useGoBack } from '../shared/navigation';

export const PROBLEM_SITUATIONS = Object.keys(copy.problems) as ProblemSituation[];

/** Só para desenvolvimento: escolhe o cenário da demonstração e mostra as 12 mensagens de erro. */
export function DevScenariosScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const { state } = useObd();
  const demo = useDemoScenario();
  // Fora do desenvolvimento não há demonstração: a tela não existe nem por link direto.
  if (!demo) return <Redirect href="/" />;
  const { scenarioId, setScenario } = demo;

  return (
    <Screen title={copy.devScenarios.title} origin={state.origin} onBack={goBack}>
      <AppText color={colors.textSecondary}>{copy.devScenarios.intro}</AppText>
      <Card>
        {DEMO_SCENARIOS.map((scenario) => {
          const selected = scenario.id === scenarioId;
          return (
            <Pressable
              key={scenario.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={copy.devScenarios.choose(scenario.label)}
              onPress={() => setScenario(scenario.id)}
              style={[styles.option, selected && styles.selected]}
            >
              <AppText variant={selected ? 'bodyStrong' : 'body'} style={styles.flex}>
                {scenario.label}
              </AppText>
              {selected ? (
                <AppText variant="caption" color={colors.primary}>
                  {`✓ ${copy.devScenarios.selected}`}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </Card>
      <AppText variant="subtitle" accessibilityRole="header">
        {copy.devScenarios.errorsTitle}
      </AppText>
      <View style={styles.errors}>
        {PROBLEM_SITUATIONS.map((situation) => (
          <Pressable
            key={situation}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/dev-erro', params: { situacao: situation } })}
            style={styles.option}
          >
            <AppText style={styles.flex}>{copy.problems[situation].title}</AppText>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.primarySoft },
  flex: { flex: 1 },
  errors: { gap: spacing.sm },
});
