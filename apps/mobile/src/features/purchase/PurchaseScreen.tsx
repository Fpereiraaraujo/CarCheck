import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { clearsBetween, useClears } from '@/dtcClear/clearLog';
import { useLights } from '@/dashboard/dashboardLights';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  Screen,
  StatusBadge,
  TextField,
} from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { MIN_YEAR, validYear } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import {
  attachResult,
  canAttach,
  clearDraft,
  emptyDraft,
  parseOdometer,
  saveDraft,
  usePurchaseDraft,
  type PurchaseDraft,
} from './purchaseDraft';
import { buildPurchaseHtml, buildPurchaseText } from './purchaseDocument';
import {
  buildPurchaseReport,
  PURCHASE_CHECKS,
  type CheckAnswer,
  type InspectedCar,
} from './purchaseReport';
import { shareReportPdf } from './sharePdf';

const p = copy.purchase;

export function toInspectedCar(d: PurchaseDraft, nowYear = new Date().getFullYear()): InspectedCar {
  const odometer = parseOdometer(d.odometer);
  return {
    make: d.make.trim(),
    model: d.model.trim(),
    year: d.year.trim() ? validYear(d.year, nowYear) : null,
    odometerKm: typeof odometer === 'number' ? odometer : null,
  };
}

/** Gera o PDF com a hora de agora (fora do componente: não é cálculo de renderização). */
function shareReport(report: NonNullable<ReturnType<typeof buildPurchaseReport>>) {
  const now = Date.now();
  return shareReportPdf(
    buildPurchaseHtml(report, now),
    buildPurchaseText(report, now),
    p.reportTitle,
  );
}

/** Modo "Vou comprar este carro": roteiro do comprador + verificação + laudo em PDF. */
export function PurchaseScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const confirmDestructive = useConfirmDestructive();
  const { state, service } = useObd();
  const { entries } = useHistory();
  const stored = usePurchaseDraft();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Primeiro acesso: o laudo começa agora (verificações anteriores não valem para ele).
  useEffect(() => {
    if (!stored) saveDraft(emptyDraft(Date.now()));
  }, [stored]);

  const draft = stored ?? emptyDraft(0);
  const update = (patch: Partial<PurchaseDraft>) => saveDraft({ ...draft, ...patch });
  const setAnswer = (id: (typeof PURCHASE_CHECKS)[number], value: CheckAnswer | null) => {
    const answers = { ...draft.answers };
    if (value) answers[id] = value;
    else delete answers[id];
    update({ answers });
  };

  const usable = draft.resultId ? (entries.find((e) => e.id === draft.resultId) ?? null) : null;
  const lights = useLights(usable?.id ?? '');
  // Verificação pedida pelo roteiro que ainda não foi ligada (ex.: voltou pelo Início).
  const pending = entries.find((entry) => canAttach(draft, entry.result)) ?? null;
  const nowYear = new Date().getFullYear();
  const car = toInspectedCar(draft, nowYear);
  const yearError =
    draft.year.trim() && car.year === null ? copy.vehicle.badYear(MIN_YEAR, nowYear + 1) : null;
  const odometerError = parseOdometer(draft.odometer) === 'INVALID' ? p.badOdometer : null;

  const clears = useClears();
  const report = usable
    ? buildPurchaseReport(
        usable.result,
        car,
        draft.answers,
        lights,
        clearsBetween(clears, draft.startedAt, usable.result.startedAt),
      )
    : null;

  const runCheck = () => {
    const requestAt = Math.max(Date.now(), (draft.checkRequestedAt ?? 0) + 1);
    saveDraft({ ...draft, checkRequestedAt: requestAt });
    if (state.connection.step === 'READY') {
      service.runDiagnostic(requestAt);
      router.push('/diagnostico');
    } else {
      router.push({ pathname: '/conexao', params: { compra: String(requestAt) } });
    }
  };

  const generate = async () => {
    if (!report) return;
    setBusy(true);
    setNotice(null);
    const outcome = await shareReport(report);
    setBusy(false);
    if (outcome === 'TEXT_FALLBACK') setNotice(p.pdfUnavailable);
    if (outcome === 'FAILED') setNotice(p.pdfFailed);
  };

  return (
    <Screen
      title={p.title}
      origin={usable?.result.origin ?? state.origin}
      onBack={goBack}
      testID="purchase-screen"
      footer={
        <View style={styles.footer}>
          <Button
            label={busy ? p.generating : p.generate}
            icon="document-outline"
            disabled={!report || busy}
            {...(report ? {} : { accessibilityHint: p.needCheck })}
            onPress={() => void generate()}
            testID="purchase-generate"
          />
          {report ? (
            <Button
              label={p.shareText}
              variant="ghost"
              onPress={() => void Share.share({ message: buildPurchaseText(report, Date.now()) })}
              testID="purchase-share-text"
            />
          ) : null}
        </View>
      }
    >
      <Card>
        <AppText>{p.intro}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {p.notCautelar}
        </AppText>
      </Card>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {p.carTitle}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {p.carHint}
        </AppText>
        <TextField
          label={p.make}
          value={draft.make}
          onChangeText={(make) => update({ make })}
          maxLength={40}
          testID="purchase-make"
        />
        <TextField
          label={p.model}
          value={draft.model}
          onChangeText={(model) => update({ model })}
          maxLength={40}
          testID="purchase-model"
        />
        <TextField
          label={p.year}
          value={draft.year}
          onChangeText={(year) => update({ year })}
          keyboardType="number-pad"
          maxLength={4}
          testID="purchase-year"
        />
        {yearError ? <AppText color={statusPalette.serious.foreground}>{yearError}</AppText> : null}
        <TextField
          label={p.odometer}
          hint={p.odometerHint}
          value={draft.odometer}
          onChangeText={(odometer) => update({ odometer })}
          keyboardType="number-pad"
          maxLength={9}
          testID="purchase-odometer"
        />
        {odometerError ? (
          <AppText color={statusPalette.serious.foreground}>{odometerError}</AppText>
        ) : null}
      </Card>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {p.checksTitle}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {p.checksHint}
        </AppText>
        {PURCHASE_CHECKS.map((id) => (
          <ChoiceChips<CheckAnswer>
            key={id}
            label={p.checks[id].question}
            options={[
              { value: 'GOOD', label: p.checks[id].good },
              { value: 'BAD', label: p.checks[id].bad },
            ]}
            value={draft.answers[id] ?? null}
            onChange={(v) => setAnswer(id, v)}
            testID={`purchase-check-${id}`}
          />
        ))}
      </Card>

      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {p.checkTitle}
        </AppText>
        <AppText color={colors.textSecondary} testID="purchase-check-status">
          {usable ? p.checkUsing(formatDateTime(usable.result.finishedAt)) : p.checkNone}
        </AppText>
        {pending ? (
          <Button
            label={p.useCheck(formatDateTime(pending.result.finishedAt))}
            icon="checkmark-circle-outline"
            onPress={() => attachResult(draft, pending.id)}
            testID="purchase-use-check"
          />
        ) : null}
        <Button
          label={usable ? p.runAgain : p.runCheck}
          variant={usable ? 'secondary' : 'primary'}
          icon="speedometer-outline"
          onPress={runCheck}
          testID="purchase-run-check"
        />
      </Card>

      {report ? (
        <Card testID="purchase-report">
          <AppText variant="subtitle" accessibilityRole="header">
            {p.summaryTitle}
          </AppText>
          <AppText variant="bodyStrong" testID="purchase-summary">
            {p.summary(report.serious, report.attention)}
          </AppText>
          {report.findings.map((f, i) => (
            <View key={i} style={styles.finding} testID={`purchase-finding-${f.tone}`}>
              <StatusBadge tone={f.tone} label={p.tones[f.tone]} />
              <AppText>{f.text}</AppText>
            </View>
          ))}
          <AppText variant="caption" color={colors.textSecondary}>
            {p.disclaimer}
          </AppText>
        </Card>
      ) : null}

      {notice ? (
        <Card>
          <AppText testID="purchase-notice">{notice}</AppText>
        </Card>
      ) : null}

      <Button
        label={p.restart}
        variant="ghost"
        onPress={() =>
          confirmDestructive(p.restartTitle, p.restartBody, () => {
            clearDraft();
            setNotice(null);
          })
        }
        testID="purchase-restart"
      />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  footer: { gap: spacing.sm },
  finding: { gap: spacing.xs, paddingVertical: spacing.xs },
}));
