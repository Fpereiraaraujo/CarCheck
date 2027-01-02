import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { getLights } from '@/dashboard/dashboardLights';
import { useConfirmDestructive } from '@/design-system/confirm';
import { AppText, Button, Card, ChoiceChips, Screen } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { compareWithPrevious, eligibleComparisonEntries } from '@/history/compare';
import { useHistory } from '@/history/HistoryProvider';

import { RepairEntry } from '../repair/RepairEntry';
import { ResultBody } from '../result/ResultScreen';
import { useGoBack } from '../shared/navigation';
import { diagnosticDocument } from './diagnosticDocument';
import { shareReportPdf } from '../purchase/sharePdf';

export function HistoryDetailScreen() {
  const confirmDestructive = useConfirmDestructive();
  const router = useRouter();
  const goBack = useGoBack();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries, remove } = useHistory();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [baselineId, setBaselineId] = useState<string | null>(null);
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
  const baselines = eligibleComparisonEntries(result, entries);
  const baseline = baselines.find((item) => item.id === baselineId) ?? baselines[0];
  const exportPdf = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const document = diagnosticDocument(result, getLights(result.id));
      const outcome = await shareReportPdf(
        document.html,
        document.text,
        copy.benchmark.diagnosticPdf,
        copy.pdfNames.diagnostic,
        result.finishedAt,
      );
      if (outcome === 'FAILED') setNotice(copy.benchmark.exportFailed);
      if (outcome === 'TEXT_FALLBACK') setNotice(copy.benchmark.exportFallback);
    } catch {
      setNotice(copy.benchmark.exportFailed);
    } finally {
      setBusy(false);
    }
  };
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
      {baseline ? (
        <Card testID="history-baselines">
          <ChoiceChips
            label={copy.benchmark.beforeAfter}
            options={baselines.map((item) => ({
              value: item.id,
              label: formatDateTime(item.result.finishedAt),
            }))}
            value={baseline.id}
            onChange={setBaselineId}
            testID="compare-baseline"
          />
          <AppText variant="caption">{copy.benchmark.beforeAfterNote}</AppText>
        </Card>
      ) : null}
      <ResultBody
        result={result}
        past
        repair={<RepairEntry result={result} />}
        comparison={compareWithPrevious(result, baseline ? [baseline] : [])}
        onOpenFault={(codigo) =>
          router.push({ pathname: '/falha/[codigo]', params: { codigo, verificacao: entry.id } })
        }
        onXray={(codigo) =>
          router.push({ pathname: '/raio-x', params: { codigo, verificacao: entry.id } })
        }
      />
      <Button
        label={busy ? copy.benchmark.exportBusy : copy.benchmark.diagnosticPdf}
        icon="document-outline"
        variant="secondary"
        disabled={busy}
        onPress={() => void exportPdf()}
        testID="history-export-pdf"
      />
      {notice ? <AppText>{notice}</AppText> : null}
    </Screen>
  );
}
