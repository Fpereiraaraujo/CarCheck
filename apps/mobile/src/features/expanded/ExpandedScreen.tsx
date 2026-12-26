import {
  EXPANDED_PID_IDS,
  expandedSupport,
  type ExpandedOutcome,
  type ExpandedPidId,
  type ConnectionState,
} from '@carcheck/obd-core';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, NavRow, Screen } from '@/design-system/components';
import { formatDateTime, formatReading, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { useGoBack } from '@/features/shared/navigation';
import { useObd } from '@/obd/ObdProvider';
import { allowsExpandedReal } from '@/vehicle/expandedCar';
import { getGarage, useVehicle, vehicleName } from '@/vehicle/vehicle';
import { forCar, loadProfiles, saveProfile } from './compatibility';
import { ManufacturerCoverage } from './ManufacturerCoverage';

const c = copy.expanded;
/** Sem dado ou não suportado não é defeito de conversa; prazo vencido e resposta inválida param. */
const CONTINUES: ReadonlySet<string> = new Set(['OK', 'NO_DATA', 'UNSUPPORTED']);
function shown(outcome: ExpandedOutcome | null): string {
  if (!outcome) return c.busy;
  if (outcome.status !== 'DONE') return c.results[outcome.status];
  if (outcome.reading.status !== 'OK') return formatReading(outcome.reading).text;
  const { value, unit } = outcome.reading;
  const decimal = unit === 'volt' || unit === 'none' ? 3 : unit === 'l/h' || unit === 'kpa' ? 2 : 1;
  return `${value.toFixed(decimal).replace('.', ',')} ${unitLabel(unit)}`.trim();
}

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
        if (outcome?.status !== 'DONE' || !CONTINUES.has(outcome.reading.status)) break;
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
  return (
    <Screen origin={state.origin} onBack={goBack} title={c.title} testID="expanded-screen">
      <AppText color={colors.textSecondary}>{c.intro}</AppText>
      <Card>
        <AppText variant="bodyStrong">
          {simulation ? c.simulated : realAllowed ? c.realReady : c.review}
        </AppText>
        {connected ? (
          <>
            <AppText>
              {c.protocol}: {connected.capabilities.protocol ?? c.unknownProtocol}
            </AppText>
            {evidence ? (
              <AppText variant="subtitle">{c.count(count, EXPANDED_PID_IDS.length)}</AppText>
            ) : null}
            {car && !simulation ? (
              <AppText>
                {vehicleName(car)} · {c.engine(car.engine)}
              </AppText>
            ) : null}
            {canSave ? (
              <>
                <Button
                  label={confirmedHere ? c.save : c.confirm}
                  onPress={
                    confirmedHere
                      ? save
                      : () => setConfirmed({ connection: connected, carId: car.id })
                  }
                  testID="expanded-save-profile"
                />
                {notice?.connection === connected && notice.carId === car.id ? (
                  <AppText variant="caption">{notice.message}</AppText>
                ) : null}
              </>
            ) : null}
          </>
        ) : (
          <>
            <AppText>{c.noConnection}</AppText>
            <Button label={copy.live.connect} onPress={() => router.push('/conexao')} />
          </>
        )}
      </Card>
      <Card testID="expanded-pilot-readiness">
        <AppText variant="subtitle" accessibilityRole="header">
          {c.pilotTitle}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {c.pilotIntro}
        </AppText>
        {pilot ? (
          <>
            <AppText variant="bodyStrong">
              {c.pilotCount(pilot.candidateIds.length, EXPANDED_PID_IDS.length)}
            </AppText>
            <AppText>{c.pilotStatus[pilot.status]}</AppText>
          </>
        ) : (
          <AppText>{c.pilotUnknown}</AppText>
        )}
        <AppText variant="caption" color={colors.textSecondary}>
          {simulation ? c.simulatedSafety : realAllowed ? c.realSafety : c.pilotSafety}
        </AppText>
      </Card>
      {saved && state.origin === 'REAL' ? (
        <Card testID="expanded-saved-profile">
          <AppText variant="subtitle">{c.observed}</AppText>
          <AppText>
            {saved.make} {saved.model} {saved.year} · {c.engine(saved.engine)}
          </AppText>
          <AppText>
            {saved.protocol} · {c.observedAt(formatDateTime(saved.at))}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {c.historyOnly}
          </AppText>
          <AppText>
            {c.count(
              EXPANDED_PID_IDS.filter((id) => expandedSupport(id, saved.evidence) === 'ADVERTISED')
                .length,
              EXPANDED_PID_IDS.length,
            )}
          </AppText>
          {!connected
            ? EXPANDED_PID_IDS.filter(
                (id) => expandedSupport(id, saved.evidence) === 'ADVERTISED',
              ).map((id) => (
                <AppText key={id} variant="caption">
                  {c.labels[id]}
                </AppText>
              ))
            : null}
        </Card>
      ) : null}
      {state.origin === 'REAL' ? <ManufacturerCoverage car={car} /> : null}
      {realAllowed && connected && car && offered.length > 0 && !onCarHere ? (
        <Card testID="expanded-confirm-car">
          <AppText variant="subtitle" accessibilityRole="header">
            {c.confirmCarTitle(vehicleName(car))}
          </AppText>
          <AppText>{c.confirmCarBody}</AppText>
          <Button
            label={c.confirmCar}
            onPress={() => setOnCar({ connection: connected, carId: car.id })}
            testID="expanded-confirm-car-yes"
          />
        </Card>
      ) : null}
      {realAllowed && readable.length > 0 ? (
        <Button
          label={busy ? c.reading : c.readAll(readable.length)}
          disabled={busy !== null}
          onPress={() => void read(readable)}
          testID="expanded-read-all"
        />
      ) : null}
      <Card>
        {EXPANDED_PID_IDS.map((id) => {
          const support = expandedSupport(id, evidence);
          const outcome = results?.connection === connected ? results?.outcomes[id] : undefined;
          return (
            <View key={id} style={styles.row} testID={`expanded-${id}`}>
              <AppText variant="bodyStrong">{c.labels[id]}</AppText>
              <AppText color={colors.textSecondary} variant="caption">
                {c.status[support]}
              </AppText>
              {id === 'HYBRID_REMAINING_LIFE' ? (
                <AppText variant="caption">{c.hybridNote}</AppText>
              ) : null}
              {id === 'ENGINE_OIL_TEMP' ? <AppText variant="caption">{c.oilNote}</AppText> : null}
              {outcome !== undefined ? (
                <AppText variant="subtitle">{shown(outcome)}</AppText>
              ) : null}
              {support === 'ADVERTISED' && pilot && !(realAllowed && offered.includes(id)) ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {pilot.candidateIds.includes(id)
                    ? simulation
                      ? c.simulatedPilotCandidate
                      : c.pilotCandidate
                    : c.pilotBlocked}
                </AppText>
              ) : null}
              {readable.includes(id) ? (
                <Button
                  label={busy === id ? c.reading : simulation ? c.test : c.readOne}
                  variant="secondary"
                  disabled={busy !== null}
                  onPress={() => void read([id])}
                />
              ) : null}
            </View>
          );
        })}
      </Card>
      <Card>
        <NavRow
          icon="list-outline"
          title={c.tests}
          subtitle={c.testsHint}
          onPress={() => router.push('/testes-central')}
        />
        {state.origin !== 'REAL' ? (
          <>
            <AppText variant="subtitle">{c.otherTitle}</AppText>
            <AppText color={colors.textSecondary}>{c.other}</AppText>
          </>
        ) : null}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
}));
