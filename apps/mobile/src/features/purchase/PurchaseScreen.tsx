import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Share, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useLights } from '@/dashboard/dashboardLights';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  ChoiceChips,
  MoreInfo,
  NavRow,
  Screen,
  StatusBadge,
  StatusPill,
  TextField,
} from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useMoving } from '@/obd/useMoving';
import { claimScanner, releaseScanner } from '@/obd/scannerLoops';
import { useTripState } from '@/trip/tripRecorder';
import { MIN_YEAR, validYear } from '@/vehicle/vehicle';

import { STATE_TONE } from '@/features/xray/model';
import { useGoBack } from '../shared/navigation';
import {
  attachResult,
  canAttach,
  clearDraft,
  createPurchaseCandidate,
  emptyDraft,
  MAX_PURCHASE_CANDIDATES,
  nextPurchaseRequestAt,
  normalizePlate,
  parseOdometer,
  selectPurchaseCandidate,
  usePurchaseCandidates,
  usePurchaseDraft,
  updatePurchaseDraft,
  validPlate,
  type PurchaseDraft,
} from './purchaseDraft';
import { buildPurchaseHtml, buildPurchaseText } from './purchaseDocument';
import {
  buildPurchaseReport,
  purchaseSummary,
  purchaseReadingDetails,
  PURCHASE_CHECKS,
  type CheckAnswer,
  type InspectedCar,
} from './purchaseReport';
import { shareReportPdf } from './sharePdf';
import { parseBrlMinor } from './marketPrice';
import { PurchaseCatalogPicker } from './PurchaseCatalogPicker';
import { PurchaseComparisonCard } from './PurchaseComparisonCard';
import { PurchaseFipeCard } from './PurchaseFipeCard';
import { PurchaseHistoryCard } from './PurchaseHistoryCard';
import { historyReportLines } from './vehicleHistory';
import { Conversation } from '@/features/ai/AiScreen';
import { buildPurchaseContext } from '@/intelligence/purchaseContext';
import { forgetCarAnalysis, useAnalysisHistory } from '@/intelligence/history';

const p = copy.purchase;
type Panel = 'main' | 'candidates' | 'car' | 'manual' | 'review' | 'price';
type CheckId = (typeof PURCHASE_CHECKS)[number];
const groups: readonly (readonly CheckId[])[] = [
  ['COLD_START', 'BULB_CHECK'],
  ['OTHER_LIGHTS', 'SMOKE', 'NOISE'],
  ['LEAKS', 'BODY', 'TIRES', 'MAINTENANCE'],
  ['CAUTELAR', 'RECALL', 'DOCUMENTS', 'RESET_CONTEXT'],
];

export function toInspectedCar(d: PurchaseDraft, nowYear = new Date().getFullYear()): InspectedCar {
  const odometer = parseOdometer(d.odometer);
  const askingPrice = parseBrlMinor(d.askingPrice);
  return {
    make: d.make.trim(),
    model: d.model.trim(),
    year: d.year.trim() ? validYear(d.year, nowYear) : null,
    odometerKm: typeof odometer === 'number' ? odometer : null,
    version: d.version.trim(),
    fuel: d.fuel.trim(),
    transmission: d.transmission.trim(),
    askingPriceMinor: typeof askingPrice === 'number' ? askingPrice : null,
    ...(d.fipe && process.env.EXPO_PUBLIC_CARCHECK_FIPE_EXPORT_AUTHORIZED === '1'
      ? { fipeReference: d.fipe.reference }
      : {}),
    ...(d.history ? { history: d.history } : {}),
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
  const moving = useMoving();
  const trip = useTripState();
  const { entries, remove } = useHistory();
  const stored = usePurchaseDraft();
  const [catalogCandidate, setCatalogCandidate] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>('main');
  const [question, setQuestion] = useState<CheckId | null>(null);
  const [details, setDetails] = useState(false);
  const [chat, setChat] = useState(false);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [guide, setGuide] = useState(false);
  const back = useCallback(() => {
    if (question) {
      setQuestion(null);
      return true;
    }
    if (panel !== 'main') {
      setCatalogCandidate(null);
      setPanel('main');
      setDetails(false);
      setChat(false);
      setPendingOnly(false);
      return true;
    }
    return false;
  }, [panel, question]);
  useFocusEffect(
    useCallback(() => {
      const handler = BackHandler.addEventListener('hardwareBackPress', back);
      return () => handler.remove();
    }, [back]),
  );

  const candidates = usePurchaseCandidates();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [consentCandidate, setConsentCandidate] = useState<string | null>(null);

  // O diário de viagens lê o scanner sozinho: espera enquanto esta tela está aberta, senão a
  // inspeção encontra a sessão ocupada.
  useFocusEffect(
    useCallback(() => {
      claimScanner('purchase');
      return () => releaseScanner('purchase');
    }, []),
  );

  // Primeiro acesso: o laudo começa agora (verificações anteriores não valem para ele).
  useEffect(() => {
    if (!stored) createPurchaseCandidate(Date.now());
  }, [stored]);

  const draft = stored ?? emptyDraft(0);
  const aiHistory = useAnalysisHistory(draft.id);
  const update = (patch: Partial<PurchaseDraft>) => {
    const changedIdentity = (
      ['make', 'model', 'year', 'version', 'fuel', 'transmission'] as const
    ).some((key) => patch[key] !== undefined && patch[key] !== draft[key]);
    updatePurchaseDraft(draft.id, { ...(changedIdentity ? { fipe: null } : {}), ...patch });
  };
  const setAnswer = (id: (typeof PURCHASE_CHECKS)[number], value: CheckAnswer | null) => {
    const answers = { ...draft.answers };
    if (value) answers[id] = value;
    else delete answers[id];
    update({ answers });
  };

  const usable = draft.resultId
    ? draft.resultSnapshot?.id === draft.resultId
      ? { id: draft.resultId, result: draft.resultSnapshot }
      : (entries.find(
          (e) =>
            e.id === draft.resultId &&
            e.result.context?.purchaseRequestAt != null &&
            (e.result.context.purchaseCandidateId === undefined ||
              e.result.context.purchaseCandidateId === draft.id),
        ) ?? null)
    : null;
  const lights = useLights(usable?.id ?? '');
  // Verificação pedida pelo roteiro que ainda não foi ligada (ex.: voltou pelo Início).
  const pending =
    draft.pendingSnapshot && canAttach(draft, draft.pendingSnapshot)
      ? { id: draft.pendingSnapshot.id, result: draft.pendingSnapshot }
      : (entries.find((entry) => canAttach(draft, entry.result)) ?? null);
  const nowYear = new Date().getFullYear();
  const car = toInspectedCar(draft, nowYear);
  const yearError =
    draft.year.trim() && car.year === null ? copy.vehicle.badYear(MIN_YEAR, nowYear + 1) : null;
  const odometerError = parseOdometer(draft.odometer) === 'INVALID' ? p.badOdometer : null;
  const priceError = parseBrlMinor(draft.askingPrice) === 'INVALID';
  const plateError = !validPlate(draft.plate);
  const locked = state.purchaseInspection != null;
  const confirmed = consentCandidate === draft.id;

  const answered = PURCHASE_CHECKS.filter((id) => draft.answers[id] != null).length;
  const hasData =
    usable ||
    draft.history ||
    answered > 0 ||
    draft.notes.trim() ||
    draft.fipe ||
    car.askingPriceMinor !== null;
  const report = hasData
    ? buildPurchaseReport(usable?.result ?? null, car, draft.answers, lights, [], draft.notes)
    : null;

  const runCheck = () => {
    if (moving || !confirmed || trip.status === 'RUNNING') return;
    const requestAt = nextPurchaseRequestAt(Date.now());
    if (!service.beginPurchaseInspection(requestAt, draft.id)) {
      setNotice(p.inspectionBusy);
      return;
    }
    updatePurchaseDraft(draft.id, {
      checkRequestedAt: requestAt,
      lastRequestAt: requestAt,
      consentAt: requestAt,
    });
    if (state.connection.step === 'READY') {
      service.runDiagnostic(requestAt, draft.id);
      router.push('/diagnostico');
    } else {
      router.push({
        pathname: '/conexao',
        params: { compra: String(requestAt), candidato: draft.id },
      });
    }
  };

  const newCandidate = () => {
    if (!createPurchaseCandidate(Date.now())) setNotice(p.candidateLimit);
    else {
      setNotice(null);
      setConsentCandidate(null);
      setPanel('car');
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

  const candidateName =
    draft.nickname.trim() ||
    [draft.make, draft.model, draft.year].filter(Boolean).join(' ') ||
    p.unnamedCandidate;
  const titles = {
    main: p.title,
    candidates: p.candidates,
    car: p.editCar,
    manual: p.manual,
    review: p.summaryTitle,
    price: copy.features.items.fipe,
  };
  const groupIndex = groups.findIndex((ids) => question && ids.includes(question));
  const group = groups[groupIndex] ?? [];
  const pos = question ? group.indexOf(question) : -1;
  const advance = () => setQuestion(group[pos + 1] ?? null);
  const openQuestion = (id: CheckId) => {
    setPanel('manual');
    setQuestion(id);
  };
  const plateField = (
    <>
      <TextField
        label={p.plate}
        value={draft.plate}
        maxLength={8}
        autoCapitalize="characters"
        onChangeText={(plate) => {
          const next = normalizePlate(plate);
          // Histórico é da placa consultada: trocou a placa, o resultado antigo sai.
          update(next === draft.plate ? { plate: next } : { plate: next, history: null });
        }}
        testID="purchase-plate"
      />
      {plateError ? <AppText color={statusPalette.serious.foreground}>{p.badPlate}</AppText> : null}
    </>
  );
  return (
    <Screen
      key={panel + draft.id + (question ?? '')}
      title={titles[panel]}
      origin={usable?.result.origin ?? state.origin}
      onBack={() => {
        if (!back()) goBack();
      }}
      testID="purchase-screen"
      footer={
        panel === 'review' && report ? (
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
        ) : undefined
      }
    >
      {notice ? (
        <Card>
          <AppText testID="purchase-notice">{notice}</AppText>
        </Card>
      ) : null}

      {panel === 'main' ? (
        <>
          <NavRow
            icon="car-outline"
            title={candidateName}
            subtitle={p.manage}
            onPress={() => setPanel('candidates')}
            testID="purchase-manage"
          />
          <Card>
            <ChoiceChips
              label={p.modality}
              options={[
                { value: 'HISTORY', label: p.modes.HISTORY },
                { value: 'ELECTRONIC', label: p.modes.ELECTRONIC },
                { value: 'INTEGRATED', label: p.modes.INTEGRATED },
              ]}
              value={draft.mode}
              onChange={(mode) => {
                if (mode && !locked) {
                  setConsentCandidate(null);
                  update({ mode });
                }
              }}
              testID="purchase-mode"
            />
            {locked ? <AppText color={colors.textSecondary}>{p.inspectionAlert}</AppText> : null}
          </Card>

          {locked ? (
            <Button
              variant="secondary"
              label={p.endInspection}
              onPress={() => {
                service.disconnect();
                setConsentCandidate(null);
              }}
            />
          ) : null}
          {draft.mode !== 'HISTORY' || usable || pending ? (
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
                  onPress={() => attachResult(draft, pending.id, pending.result)}
                  testID="purchase-use-check"
                />
              ) : null}
              <Button
                label={p.inspectionConsent}
                variant={confirmed ? 'primary' : 'secondary'}
                icon={confirmed ? 'checkmark-circle-outline' : 'shield-checkmark-outline'}
                onPress={() => setConsentCandidate(confirmed ? null : draft.id)}
                testID="purchase-consent"
              />
              <Button
                label={usable ? p.runAgain : p.runCheck}
                variant={usable ? 'secondary' : 'primary'}
                icon="speedometer-outline"
                onPress={runCheck}
                disabled={
                  !confirmed ||
                  pending !== null ||
                  trip.status === 'RUNNING' ||
                  (locked && state.purchaseInspection?.candidateId !== draft.id)
                }
                testID="purchase-run-check"
              />
            </Card>
          ) : null}
          {draft.mode !== 'ELECTRONIC' ? (
            <>
              <Card>
                {plateField}
                <AppText variant="caption">{p.documentNote}</AppText>
              </Card>
              <PurchaseHistoryCard
                key={draft.id}
                plate={draft.plate}
                history={draft.history}
                onResult={(history) => update({ history })}
              />
            </>
          ) : null}
          {report ? (
            <Button
              label={p.review}
              icon="document-text-outline"
              testID="purchase-review"
              onPress={() => {
                setPendingOnly(false);
                setPanel('review');
              }}
            />
          ) : null}
          <NavRow
            icon="create-outline"
            title={p.editCar}
            subtitle={candidateName}
            testID="purchase-edit"
            onPress={() => setPanel('car')}
          />
          <NavRow
            icon="list-outline"
            title={p.manual}
            subtitle={p.progress(answered, PURCHASE_CHECKS.length)}
            testID="purchase-manual"
            onPress={() => setPanel('manual')}
          />
          <NavRow
            icon="cash-outline"
            title={p.fipeTitle}
            subtitle={p.priceHint}
            testID="purchase-price-open"
            onPress={() => setPanel('price')}
          />
          {!report ? <AppText variant="caption">{p.draftLabel}</AppText> : null}
          <AppText variant="caption">{p.notCautelar}</AppText>
          <Button
            label={guide ? p.collapse : p.guide}
            variant="ghost"
            onPress={() => setGuide(!guide)}
          />
          {guide ? <AppText>{p.intro}</AppText> : null}
        </>
      ) : null}
      {panel === 'candidates' ? (
        <>
          <Card testID="purchase-candidates">
            <AppText variant="subtitle">{p.candidates}</AppText>
            {candidates.map((candidate) => (
              <Button
                key={candidate.id}
                label={
                  candidate.nickname ||
                  [candidate.make, candidate.model, candidate.year].filter(Boolean).join(' ') ||
                  p.unnamedCandidate
                }
                variant={candidate.id === draft.id ? 'primary' : 'secondary'}
                disabled={locked}
                onPress={() => {
                  selectPurchaseCandidate(candidate.id);
                  setPanel('main');
                  setNotice(null);
                  setConsentCandidate(null);
                }}
                testID={`purchase-candidate-${candidate.id}`}
              />
            ))}
            <Button
              label={p.newCandidate}
              icon="add-circle-outline"
              variant="secondary"
              disabled={locked || candidates.length >= MAX_PURCHASE_CANDIDATES}
              onPress={newCandidate}
              testID="purchase-new-candidate"
            />
            {locked ? (
              <Button
                label={p.endInspection}
                variant="secondary"
                onPress={() => {
                  service.disconnect();
                  setConsentCandidate(null);
                }}
                testID="purchase-end-inspection"
              />
            ) : null}
          </Card>
          {!locked ? (
            <PurchaseComparisonCard active={draft} candidates={candidates} key={draft.id} />
          ) : null}
          <Button
            label={p.deleteCandidate}
            variant="ghost"
            disabled={locked}
            onPress={() =>
              confirmDestructive(p.restartTitle, p.restartBody, () => {
                const records = entries.filter(
                  (entry) =>
                    entry.result.context?.purchaseCandidateId === draft.id ||
                    (entry.id === draft.resultId &&
                      entry.result.context?.purchaseRequestAt != null),
                );
                clearDraft();
                setPanel('main');
                setConsentCandidate(null);
                forgetCarAnalysis(draft.id);
                void (async () => {
                  for (const record of records) await remove(record.id);
                })();
                setNotice(null);
              })
            }
            testID="purchase-restart"
          />
        </>
      ) : null}
      {panel === 'car' ? (
        <>
          <Card>
            <AppText variant="subtitle" accessibilityRole="header">
              {p.carTitle}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {p.carHint}
            </AppText>
            <TextField
              label={p.nickname}
              value={draft.nickname}
              maxLength={40}
              onChangeText={(nickname) => update({ nickname })}
              testID="purchase-nickname"
            />
            {plateField}
            <Button
              label={p.catalogSelection}
              variant="secondary"
              onPress={() => setCatalogCandidate(draft.id)}
              testID="purchase-catalog-open"
            />
            {catalogCandidate === draft.id ? (
              <PurchaseCatalogPicker
                key={draft.id}
                onSelect={(patch) => {
                  update(patch);
                  setCatalogCandidate(null);
                }}
                onCancel={() => setCatalogCandidate(null)}
              />
            ) : null}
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
            {yearError ? (
              <AppText color={statusPalette.serious.foreground}>{yearError}</AppText>
            ) : null}
            <TextField
              label={p.version}
              value={draft.version}
              maxLength={40}
              onChangeText={(version) => update({ version })}
            />
            <TextField
              label={p.fuel}
              value={draft.fuel}
              maxLength={40}
              onChangeText={(fuel) => update({ fuel })}
            />
            <TextField
              label={p.transmission}
              value={draft.transmission}
              maxLength={40}
              onChangeText={(transmission) => update({ transmission })}
            />
            <TextField
              label={p.askingPrice}
              value={draft.askingPrice}
              maxLength={20}
              keyboardType="decimal-pad"
              onChangeText={(askingPrice) => update({ askingPrice })}
              testID="purchase-price"
            />
            {priceError ? (
              <AppText color={statusPalette.serious.foreground}>{p.badPrice}</AppText>
            ) : null}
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
          <Button label={p.done} onPress={back} testID="purchase-car-done" />
        </>
      ) : null}
      {panel === 'price' ? (
        <>
          <Card>
            <TextField
              label={p.askingPrice}
              keyboardType="decimal-pad"
              maxLength={20}
              value={draft.askingPrice}
              onChangeText={(askingPrice) => update({ askingPrice })}
              testID="purchase-price"
            />
            {priceError ? (
              <AppText color={statusPalette.serious.foreground}>{p.badPrice}</AppText>
            ) : null}
          </Card>
          <PurchaseFipeCard
            key={JSON.stringify([
              draft.id,
              draft.make,
              draft.model,
              draft.year,
              draft.version,
              draft.fuel,
            ])}
            price={car.askingPriceMinor ?? null}
            year={car.year}
            binding={draft.fipe}
            onBind={(fipe) => update({ fipe })}
          />
        </>
      ) : null}
      {panel === 'manual' ? (
        <>
          <AppText variant="caption">{p.manualHint}</AppText>
          {question ? (
            <Card>
              <AppText variant="subtitle">
                {p.groups[groupIndex]} · {p.progress(pos + 1, group.length)}
              </AppText>
              <ChoiceChips<CheckAnswer>
                key={question}
                label={p.checks[question].question}
                options={[
                  { value: 'GOOD', label: p.checks[question].good },
                  { value: 'BAD', label: p.checks[question].bad },
                  { value: 'NA', label: p.notApplicable },
                ]}
                value={draft.answers[question] ?? null}
                onChange={(v) => setAnswer(question, v)}
                testID={'purchase-check-' + question}
              />
              <Button
                label={
                  draft.answers[question]
                    ? pos === group.length - 1
                      ? p.finishGroup
                      : p.nextQuestion
                    : p.skip
                }
                variant={draft.answers[question] ? 'primary' : 'secondary'}
                testID="purchase-next"
                onPress={advance}
              />
              {pos > 0 ? (
                <Button
                  label={p.previous}
                  variant="ghost"
                  onPress={() => setQuestion(group[pos - 1] ?? null)}
                />
              ) : null}
            </Card>
          ) : (
            <>
              <AppText variant="bodyStrong">
                {p.checked} · {p.progress(answered, PURCHASE_CHECKS.length)}
              </AppText>
              {groups.map((ids, i) => (
                <NavRow
                  key={i}
                  icon="list-outline"
                  title={p.groups[i] ?? p.manual}
                  subtitle={p.progress(
                    ids.filter((id) => draft.answers[id] != null).length,
                    ids.length,
                  )}
                  onPress={() =>
                    openQuestion(ids.find((id) => draft.answers[id] == null) ?? ids[0]!)
                  }
                  testID={'purchase-group-' + i}
                />
              ))}
              <Card>
                <TextField
                  label={p.notes}
                  hint={p.notesHint}
                  value={draft.notes}
                  onChangeText={(notes) => update({ notes })}
                  maxLength={500}
                  multiline
                  testID="purchase-notes"
                />
              </Card>
              <Button
                label={p.review}
                testID="purchase-review"
                onPress={() => {
                  setPendingOnly(false);
                  setPanel('review');
                }}
              />
            </>
          )}
        </>
      ) : null}
      {panel === 'review' ? (
        <>
          <AppText variant="bodyStrong">{candidateName}</AppText>
          {!report ? <AppText>{p.draftLabel}</AppText> : null}
          {report ? (
            <Card testID="purchase-report">
              <AppText variant="subtitle" accessibilityRole="header">
                {p.localAiTitle}
              </AppText>
              <MoreInfo text={p.localAiHint} />
              <AppText variant="bodyStrong">{p.electronicState[report.electronic]}</AppText>
              <AppText variant="bodyStrong" testID="purchase-summary">
                {purchaseSummary(report)}
              </AppText>
              {report.findings.map((f, i) => (
                <View key={i} style={styles.finding} testID={`purchase-finding-${f.tone}`}>
                  <StatusBadge tone={f.tone} label={p.tones[f.tone]} />
                  <AppText>{f.text}</AppText>
                </View>
              ))}
              <Button
                label={details ? p.collapse : p.evidence}
                variant="secondary"
                testID="purchase-evidence"
                onPress={() => setDetails(!details)}
              />
              {details ? (
                <>
                  {report.systems.length ? (
                    <View style={styles.finding} testID="purchase-systems">
                      <AppText variant="bodyStrong" accessibilityRole="header">
                        {p.systemsTitle}
                      </AppText>
                      {report.systems.map((s) => (
                        <View key={s.name} style={styles.system}>
                          <AppText style={styles.systemName}>{s.name}</AppText>
                          <View style={styles.systemState}>
                            <StatusPill tone={STATE_TONE[s.state]} label={s.label} />
                          </View>
                        </View>
                      ))}
                      <AppText variant="caption" color={colors.textSecondary}>
                        {p.systemsHint}
                      </AppText>
                      {report.resultId ? (
                        <Button
                          label={p.openXray}
                          icon="cube-outline"
                          variant="secondary"
                          onPress={() =>
                            router.push({
                              pathname: '/raio-x',
                              params: { verificacao: report.resultId ?? '' },
                            })
                          }
                          testID="purchase-xray"
                        />
                      ) : null}
                    </View>
                  ) : null}
                  {report.codeQueries.map((item) => (
                    <AppText key={item.label}>
                      {item.label} · {item.status}
                    </AppText>
                  ))}
                  {report.readiness ? (
                    <AppText>
                      {copy.readiness.summary(report.readiness.done, report.readiness.total)}
                    </AppText>
                  ) : null}
                  {report.freezeFrame ? <AppText>{report.freezeFrame}</AppText> : null}
                  {report.readings.map((item) => (
                    <View key={item.label}>
                      <AppText>
                        {item.label} · {item.text}
                      </AppText>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {purchaseReadingDetails(item)}
                      </AppText>
                    </View>
                  ))}
                  {historyReportLines(
                    report.car.history,
                    report.car.history ? formatDateTime(report.car.history.queriedAt) : '',
                  ).map((line) => (
                    <AppText key={line} variant="caption">
                      {line}
                    </AppText>
                  ))}
                </>
              ) : null}
              <AppText variant="caption" color={colors.textSecondary}>
                {p.disclaimer}
              </AppText>
              <MoreInfo text={p.historyNotRequested} />
            </Card>
          ) : null}

          <Card>
            <AppText variant="subtitle">
              {p.manual} · {p.progress(answered, PURCHASE_CHECKS.length)}
            </AppText>
            <Button
              variant="secondary"
              label={pendingOnly ? p.collapse : p.pendingCount(PURCHASE_CHECKS.length - answered)}
              onPress={() => setPendingOnly(!pendingOnly)}
              testID="purchase-pending"
            />
            {pendingOnly
              ? PURCHASE_CHECKS.filter((id) => !draft.answers[id]).map((id) => (
                  <Button
                    key={id}
                    variant="ghost"
                    label={p.checks[id].question}
                    onPress={() => openQuestion(id)}
                  />
                ))
              : null}
            <Button variant="ghost" label={p.manual} onPress={() => setPanel('manual')} />
          </Card>
          {report &&
          trip.status !== 'RUNNING' &&
          state.diagnostic.status !== 'RUNNING' &&
          !moving ? (
            <Card>
              <Button
                variant="secondary"
                label={chat ? p.collapse : p.aiPanel}
                onPress={() => setChat(!chat)}
              />
              {chat ? (
                <>
                  <AppText variant="subtitle">{p.aiPurchaseTitle}</AppText>
                  <Conversation
                    key={draft.id}
                    vehicleId={draft.id}
                    context={buildPurchaseContext(report)}
                    focus="purchase"
                  />
                  {aiHistory.map((entry) => (
                    <AppText key={entry.id}>{entry.report}</AppText>
                  ))}
                </>
              ) : null}
            </Card>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
const useStyles = makeStyles(() => ({
  footer: { gap: spacing.sm },
  finding: { gap: spacing.xs, paddingVertical: spacing.xs },
  system: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  systemName: { flex: 1 },
  systemState: { flexShrink: 1 },
}));
