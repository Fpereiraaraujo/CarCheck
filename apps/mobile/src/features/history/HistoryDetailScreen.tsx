import { useLocalSearchParams, useRouter } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { useConfirmDestructive } from '@/design-system/confirm';
import { AppText, Button, Card, Screen } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { compareWithPrevious } from '@/history/compare';
import { useHistory } from '@/history/HistoryProvider';

import { ResultBody } from '../result/ResultScreen';
import { useGoBack } from '../shared/navigation';

export function HistoryDetailScreen() {
  const confirmDestructive = useConfirmDestructive();
  const router = useRouter();
  const goBack = useGoBack();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries, remove } = useHistory();
  const entry = entries.find((e) => e.id === id);

  if (!entry) {
    return (
      <Screen title={copy.history.title} onBack={goBack}>
        <Card>
          <AppText>{copy.history.notFound}</AppText>
        </Card>
      </Screen>
    );
  }

  const { result } = entry;
  return (
    <Screen
      title={copy.history.detailTitle(formatDateTime(result.finishedAt))}
      origin={result.origin}
      onBack={goBack}
      testID="history-detail"
      footer={
        <Button
          label={copy.history.remove}
          variant="ghost"
          onPress={() =>
            confirmDestructive(copy.history.removeTitle, copy.history.removeBody, () => {
              void remove(entry.id).then(goBack);
            })
          }
        />
      }
    >
      <ResultBody
        result={result}
        comparison={compareWithPrevious(result, entries)}
        onOpenFault={(codigo) =>
          router.push({ pathname: '/falha/[codigo]', params: { codigo, verificacao: entry.id } })
        }
        onXray={() => router.push({ pathname: '/raio-x', params: { verificacao: entry.id } })}
      />
    </Screen>
  );
}
