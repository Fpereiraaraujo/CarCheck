import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Screen,
  StatusBadge,
  StepList,
  TextField,
} from '@/design-system/components';
import { useConfirmDestructive } from '@/design-system/confirm';
import { formatDate, formatDateTime, nowMs } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import type { StatusTone } from '@/design-system/tokens';
import { useFreezes } from '@/history/freezeLog';
import { useHistory } from '@/history/HistoryProvider';
import {
  MAX_SERVICE_CHARS,
  removeRepair,
  repairProof,
  updateRepair,
  useRepairs,
  type ProofStatus,
} from '@/repair/repairs';
import { useGarage, vehicleName } from '@/vehicle/vehicle';

import { momentSentence } from '../moment/moment';
import { shareReportPdf } from '../purchase/sharePdf';
import { useGoBack } from '../shared/navigation';
import { afterText, repairDocument } from './repairDocument';

const c = copy.repair;

/** Nunca verde só por não aparecer: o verde espera os autotestes da central. */
export const PROOF_TONE = {
  OPEN: 'neutral',
  WAITING: 'info',
  RETURNED: 'attention',
  TESTING: 'info',
  PASSED: 'ok',
} as const satisfies Record<ProofStatus, StatusTone>;

export function RepairScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const goBack = useGoBack();
  const confirm = useConfirmDestructive();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries } = useHistory();
  const garage = useGarage();
  const freezes = useFreezes();
  const saved = useRepairs().find((r) => r.id === id);
  // A foto da falha pode ter sido lida depois de começar a acompanhar.
  const repair = saved && {
    ...saved,
    freeze: saved.freeze ?? freezes.find((f) => f.resultId === saved.id) ?? null,
  };
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!repair)
    return (
      <Screen title={c.title} onBack={goBack} testID="repair-screen">
        <EmptyState icon="construct-outline" title={c.notFound} />
      </Screen>
    );

  const car = garage.cars.find((x) => x.id === repair.carId) ?? null;
  const proof = repairProof(repair, entries);
  const { after, status } = proof;
  const sentence = repair.freeze ? momentSentence(repair.freeze.values) : null;
  const done = repair.doneAt !== null;

  const sharePdf = async () => {
    setBusy(true);
    setNotice(null);
    const doc = repairDocument(repair, proof, car ? vehicleName(car) : null, nowMs());
    const outcome = await shareReportPdf(doc.html, doc.text, c.title, copy.pdfNames.repair);
    if (outcome === 'FAILED') setNotice(copy.benchmark.exportFailed);
    if (outcome === 'TEXT_FALLBACK') setNotice(copy.benchmark.exportFallback);
    setBusy(false);
  };

  return (
    <Screen title={c.title} origin={repair.origin} onBack={goBack} testID="repair-screen">
      <Card testID={`repair-${status}`}>
        <StatusBadge tone={PROOF_TONE[status]} label={c.status[status].badge} />
        <AppText variant="subtitle" accessibilityRole="header">
          {c.status[status].title}
        </AppText>
        <AppText>{c.status[status].body}</AppText>
        <StepList
          steps={[
            { label: c.steps.before, state: 'done' },
            { label: c.steps.service, state: done ? 'done' : 'current' },
            { label: c.steps.after, state: after ? 'done' : done ? 'current' : 'pending' },
          ]}
        />
        {!done ? (
          <Button
            label={c.markDone}
            icon="checkmark-outline"
            onPress={() => updateRepair(repair.id, { doneAt: nowMs() })}
            testID="repair-done"
          />
        ) : status !== 'PASSED' ? (
          <Button
            label={after ? c.checkAgain : c.checkNow}
            icon="scan-outline"
            onPress={() => router.push('/conexao')}
            testID="repair-check"
          />
        ) : null}
      </Card>

      <Card testID="repair-before">
        <AppText variant="subtitle" accessibilityRole="header">
          {c.beforeTitle(formatDateTime(repair.beforeAt))}
        </AppText>
        {repair.codes.map((code) => (
          <AppText key={code}>
            {copy.xray.codeLine(code, copy.fault.explain(code)?.title ?? null)}
          </AppText>
        ))}
        {sentence ? <AppText color={colors.textSecondary}>{sentence}</AppText> : null}
      </Card>

      {done ? (
        <Card>
          <AppText variant="subtitle" accessibilityRole="header">
            {c.serviceAt(formatDate(repair.doneAt ?? 0))}
          </AppText>
          <TextField
            label={c.serviceLabel}
            hint={c.serviceHint}
            defaultValue={repair.service}
            onChangeText={(service) => updateRepair(repair.id, { service })}
            maxLength={MAX_SERVICE_CHARS}
            multiline
            testID="repair-service"
          />
        </Card>
      ) : null}

      {after ? (
        <Card testID="repair-after">
          <AppText variant="subtitle" accessibilityRole="header">
            {c.afterTitle(formatDateTime(after.finishedAt))}
          </AppText>
          {proof.codes.map((x) => (
            <AppText key={x.code}>{`${x.code}: ${afterText(x.states)}`}</AppText>
          ))}
          <AppText>
            {proof.tests ? c.tests(proof.tests.done, proof.tests.total) : c.testsUnknown}
          </AppText>
          {proof.newCodes.length ? (
            <AppText>{c.newCodes(proof.newCodes.join(', '))}</AppText>
          ) : null}
        </Card>
      ) : null}

      <Button
        label={busy ? copy.benchmark.exportBusy : c.pdf}
        icon="document-outline"
        variant="secondary"
        disabled={busy}
        onPress={() => void sharePdf()}
        testID="repair-pdf"
      />
      {notice ? <AppText accessibilityRole="alert">{notice}</AppText> : null}
      <AppText variant="caption" color={colors.textSecondary}>
        {c.disclaimer}
      </AppText>
      <Button
        label={c.remove}
        variant="ghost"
        onPress={() =>
          confirm(c.removeTitle, c.removeBody, () => {
            removeRepair(repair.id);
            goBack();
          })
        }
        testID="repair-remove"
      />
    </Screen>
  );
}
