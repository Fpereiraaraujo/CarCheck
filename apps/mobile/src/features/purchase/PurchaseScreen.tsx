import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { useLights } from '@/dashboard/dashboardLights';
import { useConfirmDestructive } from '@/design-system/confirm';
import {
  AppText,
  Button,
  Card,
  ListRow,
  MoreInfo,
  RowList,
  Screen,
  StatusBadge,
  StatusPill,
  TextField,
} from '@/design-system/components';
import { formatDateTime, formatThousands } from '@/design-system/format';
import { Appear } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, type IconName } from '@/design-system/tokens';
import { useHistory } from '@/history/HistoryProvider';
import { useObd } from '@/obd/ObdProvider';
import { useMoving } from '@/obd/useMoving';
import { claimScanner, releaseScanner } from '@/obd/scannerLoops';
import { useTripState } from '@/trip/tripRecorder';
import { MIN_YEAR, validYear } from '@/vehicle/vehicle';

import { STATE_TONE } from '@/features/xray/model';
import { useGoBack, useSystemBack } from '../shared/navigation';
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
import { formatBrlMinor, parseBrlMinor } from './marketPrice';
import { quotePatch } from './fipeCar';
import { PurchaseCatalogPicker } from './PurchaseCatalogPicker';
import { PurchaseComparisonCard } from './PurchaseComparisonCard';
import { FipeFinder, FipeOffer, FipeQuote, type FoundQuote } from './PurchaseFipeCard';
import { OfficialSources, PurchaseHistoryCard } from './PurchaseHistoryCard';
import { AnswerOption, AnswerTrack, ConfirmRow, PriceDifference } from './PurchaseParts';
import { ReportSteps, type ReportStep } from './ReportSteps';
import { historyReportLines } from './vehicleHistory';
import { Conversation } from '@/features/ai/Conversation';
import { buildPurchaseContext } from '@/intelligence/purchaseContext';
import { historyLookupEnabled } from '@/intelligence/client';
import { forgetCarChat } from '@/intelligence/chat';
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
const ORDER = groups.flat();
const GROUP_ICONS: readonly IconName[] = [
  'key-outline',
  'pulse-outline',
  'car-sport-outline',
  'document-text-outline',
];
const CHECK_ICONS: Record<CheckId, IconName> = {
  COLD_START: 'thermometer-outline',
  BULB_CHECK: 'bulb-outline',
  OTHER_LIGHTS: 'warning-outline',
  SMOKE: 'cloud-outline',
  NOISE: 'volume-high-outline',
  LEAKS: 'water-outline',
  BODY: 'color-palette-outline',
  TIRES: 'disc-outline',
  MAINTENANCE: 'build-outline',
  CAUTELAR: 'shield-checkmark-outline',
  RECALL: 'megaphone-outline',
  DOCUMENTS: 'id-card-outline',
  RESET_CONTEXT: 'battery-charging-outline',
};

export function toInspectedCar(d: PurchaseDraft, nowYear = new Date().getFullYear()): InspectedCar {
  const odometer = parseOdometer(d.odometer);
  const askingPrice = parseBrlMinor(d.askingPrice);
  const declared = d.fipe ? null : parseBrlMinor(d.fipeManual);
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
    ...(typeof declared === 'number' && declared > 0 ? { declaredReferenceMinor: declared } : {}),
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
    copy.pdfNames.purchase,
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
  /** Troca da versão da FIPE: a anterior só sai do laudo quando a nova é escolhida. */
  const [searching, setSearching] = useState(false);
  /** Build sem autorização para guardar a cotação: ela vale só nesta tela. */
  const [session, setSession] = useState<{ id: string; quote: FoundQuote } | null>(null);
  const back = () => {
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
      setSearching(false);
      return true;
    }
    return false;
  };
  useSystemBack(back);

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
    updatePurchaseDraft(draft.id, {
      ...(changedIdentity ? { fipe: null, fipeManual: '' } : {}),
      ...patch,
    });
  };
  const onQuote = (quote: FoundQuote, replace: boolean) => {
    setSearching(false);
    if (process.env.EXPO_PUBLIC_CARCHECK_FIPE_STORE_AUTHORIZED === '1')
      update(quotePatch(quote, replace ? null : draft, Date.now()));
    else setSession({ id: draft.id, quote });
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

  const quote =
    draft.fipe?.reference ?? (session?.id === draft.id ? session.quote.reference : null);
  const referenceMinor = quote?.valueMinor ?? car.declaredReferenceMinor ?? null;
  const answered = PURCHASE_CHECKS.filter((id) => draft.answers[id] != null).length;
  const hasData =
    usable ||
    draft.history ||
    answered > 0 ||
    draft.notes.trim() ||
    draft.fipe ||
    car.declaredReferenceMinor !== undefined ||
    car.askingPriceMinor !== null;
  const concerns = PURCHASE_CHECKS.filter((id) => draft.answers[id] === 'BAD').length;
  const doneSteps: ReportStep[] = [
    ...(answered === PURCHASE_CHECKS.length ? (['inspection'] as const) : []),
    ...(usable ? (['scanner'] as const) : []),
    ...(referenceMinor !== null && car.askingPriceMinor ? (['fipe'] as const) : []),
  ];
  const nextOpen = ORDER.find((id) => draft.answers[id] == null) ?? null;
  const answersOf = (ids: readonly CheckId[]) => ids.map((id) => draft.answers[id] ?? null);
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
  const candidateDetails = [
    draft.nickname.trim() ? [draft.make, draft.model, draft.year].filter(Boolean).join(' ') : '',
    car.odometerKm !== null ? `${formatThousands(car.odometerKm)} km` : '',
    draft.plate,
  ]
    .filter(Boolean)
    .join(' · ');
  const titles = {
    main: p.title,
    candidates: p.candidates,
    car: p.editCar,
    manual: p.manual,
    review: p.reviewTitle,
    price: copy.features.items.fipe,
  };
  const groupIndex = groups.findIndex((ids) => question && ids.includes(question));
  const group = groups[groupIndex] ?? [];
  const pos = question ? group.indexOf(question) : -1;
  const advance = () => setQuestion(group[pos + 1] ?? null);
  const openReview = () => {
    setPendingOnly(false);
    setPanel('review');
  };
  const openQuestion = (id: CheckId) => {
    setPanel('manual');
    setQuestion(id);
  };
  const setPlate = (plate: string) => {
    const next = normalizePlate(plate);
    // Histórico é da placa consultada: trocou a placa, o resultado antigo sai.
    update(next === draft.plate ? { plate: next } : { plate: next, history: null });
  };
  const offer = (
    <FipeOffer
      asking={draft.askingPrice}
      onAsking={(askingPrice) => update({ askingPrice })}
      askingTestID="purchase-price"
      quoted={quote && !searching ? quote.valueMinor : null}
      reference={draft.fipeManual}
      onReference={(fipeManual) => update({ fipeManual, fipe: null })}
      note={p.priceManualNote}
    />
  );
  const plateField = (
    <>
      <TextField
        label={p.plate}
        value={draft.plate}
        maxLength={8}
        autoCapitalize="characters"
        onChangeText={setPlate}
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
        panel === 'main' && report ? (
          <Button
            label={p.review}
            icon="document-text-outline"
            testID="purchase-review"
            onPress={openReview}
          />
        ) : panel === 'manual' && question ? (
          <View style={styles.questionFooter}>
            {pos > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={p.previous}
                onPress={() => setQuestion(group[pos - 1] ?? null)}
                style={({ pressed }) => [styles.previous, pressed && styles.previousPressed]}
              >
                <Ionicons
                  name="arrow-back"
                  size={24}
                  color={colors.text}
                  importantForAccessibility="no"
                />
              </Pressable>
            ) : null}
            <View style={styles.flex}>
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
            </View>
          </View>
        ) : panel === 'manual' ? (
          <View style={styles.footer}>
            {nextOpen ? (
              <Button
                label={answered ? p.continue : p.start}
                onPress={() => openQuestion(nextOpen)}
                testID="purchase-continue"
              />
            ) : null}
            {report ? (
              <Button
                label={p.review}
                variant={nextOpen ? 'ghost' : 'primary'}
                testID="purchase-review"
                onPress={openReview}
              />
            ) : null}
          </View>
        ) : panel === 'review' && report ? (
          <View style={styles.footer}>
            <Button
              label={busy ? p.generating : p.generate}
              icon="document-outline"
              disabled={busy}
              onPress={() => void generate()}
              testID="purchase-generate"
            />
            <Button
              label={p.shareText}
              variant="ghost"
              onPress={() => void Share.share({ message: buildPurchaseText(report, Date.now()) })}
              testID="purchase-share-text"
            />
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
          <View style={styles.hero}>
            <View style={styles.flex}>
              <AppText variant="display" numberOfLines={2}>
                {candidateName}
              </AppText>
              {candidateDetails ? (
                <AppText color={colors.textSecondary}>{candidateDetails}</AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={p.manage}
              onPress={() => setPanel('candidates')}
              testID="purchase-manage"
              hitSlop={8}
              style={styles.change}
            >
              <AppText variant="label" color={colors.accent}>
                {p.change}
              </AppText>
            </Pressable>
          </View>

          <Card testID="purchase-steps">
            <AppText color={colors.textSecondary}>{copy.home.highlights.purchase.body}</AppText>
            <ReportSteps done={doneSteps} />
          </Card>

          {locked ? (
            <Card>
              <AppText color={colors.textSecondary}>{p.inspectionAlert}</AppText>
              <Button
                variant="secondary"
                label={p.endInspection}
                onPress={() => {
                  service.disconnect();
                  setConsentCandidate(null);
                }}
              />
            </Card>
          ) : null}

          <RowList>
            <ListRow
              icon="create-outline"
              title={p.editCar}
              subtitle={
                [draft.version, draft.fuel, draft.transmission].filter(Boolean).join(' · ') ||
                (candidateName === p.unnamedCandidate ? p.carStepEmpty : undefined)
              }
              testID="purchase-edit"
              onPress={() => setPanel('car')}
            />
            <ListRow
              icon="clipboard-outline"
              title={p.manual}
              subtitle={concerns > 0 ? p.concerns(concerns) : undefined}
              value={p.progress(answered, PURCHASE_CHECKS.length)}
              below={answered > 0 ? <AnswerTrack answers={answersOf(ORDER)} /> : null}
              testID="purchase-manual"
              onPress={() => setPanel('manual')}
            />
            <ListRow
              icon="pricetag-outline"
              title={p.priceStep}
              subtitle={
                [
                  car.askingPriceMinor != null
                    ? `${p.askingShort}: ${formatBrlMinor(car.askingPriceMinor)}`
                    : '',
                  referenceMinor !== null
                    ? `${p.fipeShort}: ${formatBrlMinor(referenceMinor)}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || p.priceStepEmpty
              }
              testID="purchase-price-open"
              onPress={() => setPanel('price')}
            />
          </RowList>

          <Card>
            <View style={styles.cardTitle}>
              <Ionicons
                name={usable ? 'checkmark-circle' : 'hardware-chip-outline'}
                size={24}
                color={usable ? statusPalette.ok.foreground : colors.textSecondary}
                importantForAccessibility="no"
              />
              <AppText variant="subtitle" accessibilityRole="header" style={styles.flex}>
                {p.checkTitle}
              </AppText>
            </View>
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
            <ConfirmRow
              label={p.inspectionConsent}
              checked={confirmed}
              onPress={() => setConsentCandidate(confirmed ? null : draft.id)}
              testID="purchase-consent"
            />
            <Button
              label={usable ? p.runAgain : p.runCheck}
              variant={confirmed && !report ? 'primary' : 'secondary'}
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
          {historyLookupEnabled() || draft.history ? (
            <PurchaseHistoryCard
              key={draft.id}
              plate={draft.plate}
              history={draft.history}
              onResult={(history) => update({ history })}
            >
              {plateField}
              <AppText variant="caption" color={colors.textSecondary}>
                {p.documentNote}
              </AppText>
            </PurchaseHistoryCard>
          ) : null}
          <AppText variant="subtitle" accessibilityRole="header">
            {p.officialTitle}
          </AppText>
          <OfficialSources />
          <AppText variant="caption" color={colors.textSecondary}>
            {p.notCautelar}
          </AppText>
          <MoreInfo label={p.guide} text={p.intro} />
        </>
      ) : null}
      {panel === 'candidates' ? (
        <>
          <RowList testID="purchase-candidates">
            {candidates.map((candidate) => (
              <ListRow
                key={candidate.id}
                icon="car-outline"
                title={
                  candidate.nickname ||
                  [candidate.make, candidate.model, candidate.year].filter(Boolean).join(' ') ||
                  p.unnamedCandidate
                }
                selected={candidate.id === draft.id}
                trailing={candidate.id === draft.id ? 'checkmark-circle' : 'ellipse-outline'}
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
            <ListRow
              icon="add-circle-outline"
              iconColor={colors.accent}
              title={p.newCandidate}
              trailing={null}
              disabled={locked || candidates.length >= MAX_PURCHASE_CANDIDATES}
              onPress={newCandidate}
              testID="purchase-new-candidate"
            />
          </RowList>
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
                forgetCarChat(draft.id);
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
          <RowList>
            <ListRow
              icon="list-outline"
              title={p.catalogSelection}
              subtitle={p.catalogHint}
              onPress={() => setCatalogCandidate(draft.id)}
              testID="purchase-catalog-open"
            />
          </RowList>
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
          <Card style={styles.form}>
            <TextField
              label={p.nickname}
              value={draft.nickname}
              maxLength={40}
              onChangeText={(nickname) => update({ nickname })}
              testID="purchase-nickname"
            />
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
            <View style={styles.pair}>
              <View style={styles.flex}>
                <TextField
                  label={p.fuel}
                  value={draft.fuel}
                  maxLength={40}
                  onChangeText={(fuel) => update({ fuel })}
                />
              </View>
              <View style={styles.flex}>
                <TextField
                  label={p.transmission}
                  value={draft.transmission}
                  maxLength={40}
                  onChangeText={(transmission) => update({ transmission })}
                />
              </View>
            </View>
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
            {plateField}
            <AppText variant="caption" color={colors.textSecondary}>
              {p.carHint}
            </AppText>
          </Card>
          <Button label={p.done} onPress={back} testID="purchase-car-done" />
        </>
      ) : null}
      {panel === 'price' ? (
        <>
          {quote && !searching ? (
            <>
              <FipeQuote
                reference={quote}
                note={draft.fipe ? p.priceInReport : p.fipeNoStorage}
                onChange={() => setSearching(true)}
              />
              {offer}
            </>
          ) : (
            <FipeFinder
              key={draft.id}
              car={{ make: draft.make, model: draft.model, year: car.year }}
              mustMatch
              plate={draft.plate}
              onPlate={setPlate}
              onFound={onQuote}
            >
              {offer}
            </FipeFinder>
          )}
        </>
      ) : null}
      {panel === 'manual' && question ? (
        <View
          style={styles.question}
          accessibilityRole="radiogroup"
          accessibilityLabel={p.checks[question].question}
        >
          <View style={styles.questionTop}>
            <AnswerTrack answers={answersOf(group)} current={pos} />
            <AppText variant="label" color={colors.textSecondary}>
              {p.groups[groupIndex]} · {p.progress(pos + 1, group.length)}
            </AppText>
          </View>
          <Appear>
            <View style={styles.questionBody}>
              <Ionicons
                name={CHECK_ICONS[question]}
                size={44}
                color={colors.accent}
                importantForAccessibility="no"
              />
              <AppText style={styles.questionText} accessibilityRole="header">
                {p.checks[question].question}
              </AppText>
            </View>
          </Appear>
          <View style={styles.options}>
            {(
              [
                ['GOOD', p.checks[question].good],
                ['BAD', p.checks[question].bad],
                ['NA', p.notApplicable],
              ] as const
            ).map(([value, label]) => (
              <AnswerOption
                key={value}
                answer={value}
                label={label}
                selected={draft.answers[question] === value}
                onPress={() =>
                  setAnswer(question, draft.answers[question] === value ? null : value)
                }
                testID={`purchase-check-${question}-${value}`}
              />
            ))}
          </View>
          {draft.answers[question] === 'BAD' ? (
            <View style={styles.meaning} accessibilityLiveRegion="polite">
              <AppText variant="label" color={statusPalette.attention.foreground}>
                {p.whatItMeans}
              </AppText>
              <AppText color={colors.textSecondary}>{p.checks[question].finding}</AppText>
            </View>
          ) : null}
        </View>
      ) : null}
      {panel === 'manual' && !question ? (
        <>
          <View style={styles.overview}>
            <View style={styles.count}>
              <AppText variant="hero">{answered}</AppText>
              <AppText color={colors.textSecondary} style={styles.countLabel}>
                {p.countOf(PURCHASE_CHECKS.length)}
              </AppText>
            </View>
            <AnswerTrack answers={answersOf(ORDER)} />
            <AppText
              color={concerns > 0 ? statusPalette.attention.foreground : colors.textSecondary}
            >
              {concerns > 0 ? p.concerns(concerns) : answered > 0 ? p.noConcerns : p.notStarted}
            </AppText>
          </View>
          <RowList>
            {groups.map((ids, i) => {
              const done = ids.filter((id) => draft.answers[id] != null).length;
              const bad = ids.filter((id) => draft.answers[id] === 'BAD').length;
              const complete = done === ids.length;
              return (
                <ListRow
                  key={i}
                  icon={GROUP_ICONS[i] ?? 'list-outline'}
                  title={p.groups[i] ?? p.manual}
                  subtitle={bad > 0 ? p.concerns(bad) : undefined}
                  value={complete ? p.groupDone : p.progress(done, ids.length)}
                  below={done > 0 ? <AnswerTrack size="sm" answers={answersOf(ids)} /> : null}
                  onPress={() =>
                    openQuestion(ids.find((id) => draft.answers[id] == null) ?? ids[0]!)
                  }
                  testID={'purchase-group-' + i}
                />
              );
            })}
          </RowList>
          <AppText variant="caption" color={colors.textSecondary}>
            {p.manualHint}
          </AppText>
          <TextField
            label={p.notes}
            hint={p.notesHint}
            value={draft.notes}
            onChangeText={(notes) => update({ notes })}
            maxLength={500}
            multiline
            testID="purchase-notes"
          />
        </>
      ) : null}
      {panel === 'review' ? (
        <>
          <View style={styles.overview}>
            <AppText variant="display">{candidateName}</AppText>
            {report ? (
              <AppText testID="purchase-summary">{purchaseSummary(report)}</AppText>
            ) : (
              <AppText>{p.draftLabel}</AppText>
            )}
          </View>
          {referenceMinor !== null && car.askingPriceMinor ? (
            <PriceDifference
              asking={car.askingPriceMinor}
              reference={referenceMinor}
              testID="purchase-review-price"
            />
          ) : (
            <RowList>
              <ListRow
                icon="pricetag-outline"
                title={p.priceMissing}
                onPress={() => setPanel('price')}
                testID="purchase-review-price-open"
              />
            </RowList>
          )}
          {report ? (
            <Card testID="purchase-report">
              <AppText variant="subtitle" accessibilityRole="header">
                {p.findingsTitle}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {p.checkTitle}: {p.electronicState[report.electronic]}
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
              <MoreInfo label={p.localAiTitle} text={[p.localAiHint, p.historyNotRequested]} />
            </Card>
          ) : null}

          <RowList>
            <ListRow
              icon="clipboard-outline"
              title={p.manual}
              value={p.progress(answered, PURCHASE_CHECKS.length)}
              onPress={() => setPanel('manual')}
            />
            {answered < PURCHASE_CHECKS.length ? (
              <ListRow
                icon="time-outline"
                title={pendingOnly ? p.collapse : p.pendingCount(PURCHASE_CHECKS.length - answered)}
                trailing={pendingOnly ? 'chevron-up' : 'chevron-down'}
                onPress={() => setPendingOnly(!pendingOnly)}
                testID="purchase-pending"
              />
            ) : null}
            {pendingOnly
              ? ORDER.filter((id) => !draft.answers[id]).map((id) => (
                  <ListRow
                    key={id}
                    icon={CHECK_ICONS[id]}
                    title={p.checks[id].question}
                    onPress={() => openQuestion(id)}
                  />
                ))
              : null}
          </RowList>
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
const useStyles = makeStyles(({ colors }) => ({
  footer: { gap: spacing.xs },
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  change: {
    minHeight: touch.minSize - 8,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  form: { gap: spacing.md },
  pair: { flexDirection: 'row', gap: spacing.md },
  overview: { gap: spacing.sm + 4 },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  countLabel: { flexShrink: 1 },
  question: { gap: spacing.lg },
  questionTop: { gap: spacing.sm + 4 },
  questionBody: { gap: spacing.md, paddingVertical: spacing.md },
  questionText: { fontSize: 24, lineHeight: 32, fontWeight: '600' },
  options: { gap: spacing.sm + 4 },
  meaning: { gap: spacing.xs, paddingHorizontal: spacing.xs },
  questionFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  previous: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  previousPressed: { backgroundColor: colors.surfaceMuted },
  finding: { gap: spacing.xs, paddingVertical: spacing.xs },
  system: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  systemName: { flex: 1 },
  systemState: { flexShrink: 1 },
}));
