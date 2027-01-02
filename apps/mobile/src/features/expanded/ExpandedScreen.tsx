import {
  EXPANDED_PID_IDS,
  expandedSupport,
  type ExpandedOutcome,
  type ExpandedPidId,
  type ConnectionState,
} from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  ExpandRow,
  Gauge,
  ListRow,
  ProgressBar,
  RowList,
  Screen,
  SectionTitle,
} from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useGoBack } from '@/features/shared/navigation';
import { useObd } from '@/obd/ObdProvider';
import { allowsExpandedReal } from '@/vehicle/expandedCar';
import { getGarage, useVehicle, vehicleName } from '@/vehicle/vehicle';
import { forCar, loadProfiles, saveProfile } from './compatibility';
import { ManufacturerCoverage, RemainingCoverage } from './ManufacturerCoverage';
import { SensorGroups } from './SensorGroups';

const c = copy.expanded;
/** Sem dado ou não suportado não é defeito de conversa; prazo vencido e resposta inválida param. */
const CONTINUES: ReadonlySet<string> = new Set(['OK', 'NO_DATA', 'UNSUPPORTED']);

export function ExpandedScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const { state, service } = useObd();
  const car = useVehicle();
  const { colors } = useTheme();
  const styles = useStyles();
  const [profiles, setProfiles] = useState(loadProfiles);
  const [confirmed, setConfirmed] = useState<{ connection: ConnectionState; carId: string } | null>(
    null,
  );
  const [onCar, setOnCar] = useState<{ connection: ConnectionState; carId: string } | null>(null);
  const [notice, setNotice] = useState<{
    connection: ConnectionState;
    carId: string;
    message: string;
  } | null>(null);
  const [busy, setBusy] = useState<ExpandedPidId | null>(null);
  /** Quantos parâmetros a sequência em andamento pediu. */
  const [queue, setQueue] = useState(0);
  const [selected, setSelected] = useState<ExpandedPidId | null>(null);
  const inFlight = useRef(false);
  const [results, setResults] = useState<{
    connection: ConnectionState;
    outcomes: Partial<Record<ExpandedPidId, ExpandedOutcome | null>>;
  } | null>(null);
  useEffect(
    () => () => {
      if (inFlight.current) service.cancel();
    },
    [service],
  );
  const connected = state.connection.step === 'READY' ? state.connection : null;
  const evidence = connected?.capabilities.pidSupport;
  const pilot = connected?.capabilities.expandedPilot;
  const saved = forCar(car, profiles)[0];
  const count = EXPANDED_PID_IDS.filter(
    (id) => expandedSupport(id, evidence) === 'ADVERTISED',
  ).length;
  const savedOffered = EXPANDED_PID_IDS.filter(
    (id) => expandedSupport(id, saved?.evidence) === 'ADVERTISED',
  );
  const simulation = state.origin === 'SIMULATED';
  const canSave =
    !simulation &&
    state.origin === 'REAL' &&
    connected &&
    car &&
    evidence &&
    evidence.queriedBases.length > 0 &&
    connected.capabilities.protocol;
  const confirmedHere = Boolean(
    canSave && confirmed?.connection === connected && confirmed?.carId === car?.id,
  );
  // No scanner real, só o carro liberado (ADR 0104); a sessão e a fila conferem de novo.
  const realAllowed = state.origin === 'REAL' && allowsExpandedReal(car);
  // O app não sabe em que carro o scanner está: a pessoa confirma a cada conexão.
  const onCarHere = onCar?.connection === connected && onCar?.carId === car?.id;
  const canRead =
    (simulation || (realAllowed && onCarHere)) &&
    Boolean(connected) &&
    Boolean(service.readExpanded);
  const offered = EXPANDED_PID_IDS.filter(
    (id) => expandedSupport(id, evidence) === 'ADVERTISED' && pilot?.candidateIds.includes(id),
  );
  const readable = canRead ? offered : [];

  /** Um pedido de cada vez. Qualquer coisa além de uma leitura concluída encerra a sequência. */
  const read = async (ids: readonly ExpandedPidId[]) => {
    if (inFlight.current || !connected || !canRead || !ids.every((id) => readable.includes(id)))
      return;
    const origin = state.origin;
    const carId = car?.id;
    const same = () =>
      service.getState().connection === connected &&
      service.getState().origin === origin &&
      (origin === 'SIMULATED' || getGarage().activeId === carId);
    inFlight.current = true;
    setQueue(ids.length);
    setResults({ connection: connected, outcomes: {} });
    try {
      for (const id of ids) {
        if (!same()) break;
        setBusy(id);
        const outcome = (await service.readExpanded?.(id).catch(() => null)) ?? null;
        if (!same()) break;
        if (outcome?.status === 'DONE' && (outcome.id !== id || outcome.reading.origin !== origin))
          break;
        setResults((r) =>
          r?.connection === connected ? { ...r, outcomes: { ...r.outcomes, [id]: outcome } } : r,
        );
        if (outcome?.status !== 'DONE' || !CONTINUES.has(outcome.reading.status)) {
          // Abre o sensor que interrompeu: o motivo fica à vista, não só no bloco.
          setSelected(id);
          break;
        }
      }
    } finally {
      setBusy(null);
      inFlight.current = false;
    }
  };

  const save = () => {
    if (
      !car ||
      !connected ||
      !confirmedHere ||
      service.getState().connection !== connected ||
      service.getState().origin !== 'REAL' ||
      service.getState().purchaseInspection ||
      getGarage().activeId !== car.id
    )
      return;
    const ok = saveProfile(
      car,
      connected.capabilities.protocol,
      evidence,
      state.origin,
      Date.now(),
    );
    setNotice({ connection: connected, carId: car.id, message: ok ? c.saved : c.saveFailed });
    setProfiles(loadProfiles());
    setConfirmed(null);
  };

  if (state.purchaseInspection) {
    return (
      <Screen origin={state.origin} onBack={goBack}>
        <Card>
          <AppText>{copy.purchase.inspectionAlert}</AppText>
          <Button label={copy.purchase.backToReport} onPress={() => router.push('/comprar')} />
        </Card>
      </Screen>
    );
  }
  const shownOutcomes = (results?.connection === connected && results?.outcomes) || {};
  const needsConfirm = realAllowed && connected && car && offered.length > 0 && !onCarHere;
  return (
    <Screen
      origin={state.origin}
      onBack={goBack}
      title={c.title}
      info={[c.intro, simulation ? c.simulated : realAllowed ? c.realReady : c.review]}
      testID="expanded-screen"
    >
      <Card style={styles.hero}>
        <View style={styles.heroRow}>
          <Gauge
            size={116}
            stroke={11}
            fraction={evidence && count > 0 ? count / EXPANDED_PID_IDS.length : null}
            color={colors.telemetry}
            accessibilityLabel={
              evidence ? c.count(count, EXPANDED_PID_IDS.length) : c.status.UNKNOWN
            }
            testID="expanded-gauge"
          >
            <AppText variant="display">{evidence ? count : '—'}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {evidence ? c.gauge.of(EXPANDED_PID_IDS.length) : c.gauge.none}
            </AppText>
          </Gauge>
          <View style={styles.heroText}>
            {car && !simulation ? <AppText variant="subtitle">{vehicleName(car)}</AppText> : null}
            <AppText color={colors.textSecondary}>
              {!connected
                ? c.short.offline
                : simulation
                  ? c.short.simulated
                  : realAllowed
                    ? c.short.ready
                    : c.short.review}
            </AppText>
          </View>
        </View>
        {!connected ? (
          <Button
            label={copy.live.connect}
            icon="bluetooth-outline"
            onPress={() => router.push('/conexao')}
          />
        ) : null}
        {realAllowed ? (
          <View style={styles.steps}>
            {SAFETY.map(([key, icon]) => (
              <View key={key} style={styles.step}>
                <Ionicons
                  name={icon}
                  size={20}
                  color={colors.accent}
                  importantForAccessibility="no"
                />
                <AppText variant="label" style={styles.stepText}>
                  {c.safetySteps[key]}
                </AppText>
              </View>
            ))}
            <AppText variant="caption" color={colors.textSecondary}>
              {c.safetyCheck}
            </AppText>
          </View>
        ) : null}
        {needsConfirm ? (
          <View style={styles.confirm} testID="expanded-confirm-car">
            <AppText variant="subtitle" accessibilityRole="header">
              {c.confirmCarTitle(vehicleName(car))}
            </AppText>
            <AppText>{c.confirmCarBody}</AppText>
            <Button
              label={c.confirmCar}
              onPress={() => setOnCar({ connection: connected, carId: car.id })}
              testID="expanded-confirm-car-yes"
            />
          </View>
        ) : null}
        {realAllowed && readable.length > 0 ? (
          <Button
            label={busy ? c.reading : c.readAll(readable.length)}
            disabled={busy !== null}
            onPress={() => void read(readable)}
            testID="expanded-read-all"
          />
        ) : null}
        {busy && queue > 1 ? (
          <ProgressBar
            done={Object.keys(shownOutcomes).length}
            total={queue}
            label={c.readingStep(Math.min(queue, Object.keys(shownOutcomes).length + 1), queue)}
          />
        ) : null}
      </Card>
      <SensorGroups
        supportOf={(id) => expandedSupport(id, evidence)}
        outcomes={shownOutcomes}
        busy={busy}
        selected={selected}
        onSelect={setSelected}
        readable={readable}
        readLabel={simulation ? c.test : c.readOne}
        onRead={(id) => void read([id])}
        noteOf={(id) =>
          expandedSupport(id, evidence) === 'ADVERTISED' &&
          pilot &&
          !(realAllowed && offered.includes(id))
            ? pilot.candidateIds.includes(id)
              ? simulation
                ? c.simulatedPilotCandidate
                : c.pilotCandidate
              : c.pilotBlocked
            : null
        }
      />
      <SectionTitle icon="construct-outline">{c.details}</SectionTitle>
      <RowList>
        <View testID="expanded-pilot-readiness">
          <ExpandRow
            icon="shield-checkmark-outline"
            title={c.pilotTitle}
            subtitle={
              pilot
                ? c.pilotCount(pilot.candidateIds.length, EXPANDED_PID_IDS.length)
                : c.pilotUnknown
            }
          >
            <AppText>{pilot ? c.pilotStatus[pilot.status] : c.pilotUnknown}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {c.pilotIntro}
            </AppText>
            {realAllowed ? null : (
              <AppText variant="caption" color={colors.textSecondary}>
                {simulation ? c.simulatedSafety : c.pilotSafety}
              </AppText>
            )}
          </ExpandRow>
        </View>
        <ExpandRow
          icon="git-network-outline"
          title={c.compatibility}
          subtitle={
            connected
              ? `${c.protocol}: ${connected.capabilities.protocol ?? c.unknownProtocol}`
              : c.compatibilityHint
          }
          testID="expanded-compatibility"
        >
          {car && !simulation ? (
            <AppText>
              {vehicleName(car)} · {c.engine(car.engine)}
            </AppText>
          ) : null}
          {canSave ? (
            <Button
              label={confirmedHere ? c.save : c.confirm}
              variant="secondary"
              onPress={
                confirmedHere ? save : () => setConfirmed({ connection: connected, carId: car.id })
              }
              testID="expanded-save-profile"
            />
          ) : connected ? null : (
            <AppText>{c.noConnection}</AppText>
          )}
          {notice && notice.connection === connected && notice.carId === car?.id ? (
            <AppText variant="caption">{notice.message}</AppText>
          ) : null}
          {saved && state.origin === 'REAL' ? (
            <View style={styles.saved} testID="expanded-saved-profile">
              <AppText variant="bodyStrong">{c.observed}</AppText>
              <AppText>
                {saved.make} {saved.model} {saved.year} · {c.engine(saved.engine)}
              </AppText>
              <AppText>
                {saved.protocol} · {c.observedAt(formatDateTime(saved.at))}
              </AppText>
              <AppText>{c.count(savedOffered.length, EXPANDED_PID_IDS.length)}</AppText>
              {!connected
                ? savedOffered.map((id) => (
                    <AppText key={id} variant="caption">
                      {c.labels[id]}
                    </AppText>
                  ))
                : null}
              <AppText variant="caption" color={colors.textSecondary}>
                {c.historyOnly}
              </AppText>
            </View>
          ) : null}
        </ExpandRow>
        {state.origin === 'REAL' ? <ManufacturerCoverage car={car} /> : null}
        <RemainingCoverage />
        <ListRow
          icon="list-outline"
          title={c.tests}
          subtitle={c.testsHint}
          onPress={() => router.push('/testes-central')}
        />
      </RowList>
    </Screen>
  );
}

const SAFETY = [
  ['place', 'leaf-outline'],
  ['gear', 'git-compare-outline'],
  ['brake', 'hand-left-outline'],
  ['stop', 'warning-outline'],
] as const;

const useStyles = makeStyles(({ colors }) => ({
  hero: { gap: spacing.md },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroText: { flex: 1, gap: spacing.xs },
  steps: { gap: spacing.sm },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepText: { flex: 1 },
  confirm: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  saved: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
}));
