import { Redirect, useLocalSearchParams } from 'expo-router';

import { copy, type ProblemSituation } from '@/copy/pt-BR';
import { ErrorState, Screen } from '@/design-system/components';
import { useDemoScenario, useObd } from '@/obd/ObdProvider';

import { useGoBack } from '../shared/navigation';

export function DevErrorPreviewScreen() {
  const goBack = useGoBack();
  const { state } = useObd();
  const { situacao } = useLocalSearchParams<{ situacao: string }>();
  const demo = useDemoScenario();
  if (!demo) return <Redirect href="/" />;
  const situation = (situacao in copy.problems ? situacao : 'TIMEOUT') as ProblemSituation;
  return (
    <Screen title={copy.devScenarios.errorPreviewTitle} origin={state.origin} onBack={goBack}>
      <ErrorState situation={situation} onAction={goBack} />
    </Screen>
  );
}
