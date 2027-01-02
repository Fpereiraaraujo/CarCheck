import {
  DEFAULT_SHAPE,
  hasPart,
  isPartId,
  isSimulationId,
  partsForDtc,
  SHELL_LEVELS,
  SIMULATIONS,
  systemOf,
  type PartId,
  type ShellLevel,
  type SystemId,
  type XrayStats,
} from '@carcheck/car-xray';
import { ALL_LIVE_READINGS, LIVE_READINGS } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useContext, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { alertCarId } from '@/alerts/runtime';
import { useAlertsState } from '@/alerts/store';
import { copy } from '@/copy/pt-BR';
import { AppText, Button, SimulatedDataBanner, StatusPill } from '@/design-system/components';
import { formatDateTime, nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { ctaGradient, radius, spacing, touch } from '@/design-system/tokens';
import { usePurchaseCandidates } from '@/features/purchase/purchaseDraft';
import { useGoBack } from '@/features/shared/navigation';
import { useHistory } from '@/history/HistoryProvider';
import { shownLiveSensors } from '@/obd/liveSupport';
import { liveMotion } from '@/obd/motion';
import { useObd } from '@/obd/ObdProvider';
import { useMoving } from '@/obd/useMoving';
import { useLiveExtrasWhileFocused, useLiveWhileFocused } from '@/obd/useLiveWhileFocused';
import { useTripState } from '@/trip/tripRecorder';
import { useGarage, vehicleName } from '@/vehicle/vehicle';

import { BATTERY_TEST_PARTS, batteryFact, LEVEL_TONE, litParts, type Finding } from './findings';
import {
  Chip,
  LiveToggle,
  ModeTabs,
  PartsList,
  ReadingGrid,
  SystemChips,
  ToolButton,
} from './controls';
import {
  buildScene,
  diagnosticSource,
  faultsFrom,
  isPurchase,
  liveReadings,
  neighbour,
  partReadings,
  partState,
  seriousParts,
  simulatedFaults,
  simulatedReadings,
  STATE_TONE,
  systemStates,
  type PartState,
  type StateInput,
  type XrayMode,
  type XrayReadings,
} from './model';
import { PartPanel } from './PartPanel';
import { setCarShape, useXraySettings } from './settings';
import { SettingsPanel } from './SettingsPanel';
import { useCurrentCar, useFindings } from './useFindings';
import { useScreenActive } from './useScreenActive';
import { useSimulation } from './useSimulation';
import { XrayFlat } from './XrayFlat';
import { canDraw3d, XrayStage } from './XrayStage';
import { isWide, oldWebView, SystemGrid, WideCar } from './XrayWide';

const x = copy.xray;
const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const NO_FAULTS = faultsFrom([], DEFAULT_SHAPE);
/** Garagem vazia e carro em avaliação têm o próprio formato de desenho. */
const NO_CAR_SHAPE = 'default';
const PURCHASE_SHAPE = 'purchase';

interface Params extends Record<string, string | undefined> {
  codigo?: string;
  verificacao?: string;
  peca?: string;
  modo?: string;
}

/**
 * Raio-X: o carro transparente em 3D em dois lugares. "Meu carro" mostra a última verificação (ou
 * só as peças, sem scanner), e o botão Ao vivo mexe o mesmo desenho com leituras reais. "Simular
 * defeito" usa números inventados que não saem desta tela. O desenho é ilustrativo; o código
 * indica onde olhar, não o que trocar.
 */
export function XrayScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const insets = useContext(SafeAreaInsetsContext) ?? NO_INSETS;
  const goBack = useGoBack();
  const router = useRouter();
  const { codigo, verificacao, peca, modo } = useLocalSearchParams<Params>();
  const { state, service } = useObd();
  const { entries } = useHistory();
  const candidates = usePurchaseCandidates();
  const garage = useGarage();
  const alerts = useAlertsState();
  const trip = useTripState();
  const settings = useXraySettings();
  const active = useScreenActive();

  const vehicle = garage.cars.find((c) => c.id === garage.activeId) ?? null;
  const connected = state.connection.step === 'READY';
  const own = diagnosticSource(state, entries, vehicle?.id ?? null, null);
  const requested =
    verificacao === undefined
      ? own
      : diagnosticSource(state, entries, vehicle?.id ?? null, {
          id: verificacao,
          extra: candidates.flatMap((c) => c.resultSnapshot ?? []),
        });

  const [picked, setPicked] = useState<'live' | 'simulate' | 'diagnostic' | null>(() =>
    modo === 'live' || modo === 'simulate'
      ? modo
      : codigo || verificacao || peca
        ? 'diagnostic'
        : null,
  );
  // Uma verificação antiga ou de compra fala só dela: o que se sabe hoje é do carro em uso.
  // Demonstração sem nenhuma verificação real: a simulada é a de hoje, com dados simulados.
  const demo = own === null && requested?.origin !== 'REAL';
  const today = requested === null || requested.id === own?.id || (demo && !isPurchase(requested));
  const carOrigin = own?.origin ?? state.origin;
  const requestedFindings = useFindings(requested, requested?.origin ?? carOrigin, today);
  const ownFindings = useFindings(own, carOrigin);
  const car = useCurrentCar(carOrigin);
  // Sem nada para dizer do carro, a mesma tela mostra só as peças, sem estado.
  const mode: XrayMode =
    picked ?? (requested || requestedFindings.length ? 'diagnostic' : 'explore');
  const [part, setPart] = useState<PartId | null>(() =>
    isPartId(peca) ? peca : codigo ? (partsForDtc(codigo)[0] ?? null) : null,
  );
  const [system, setSystem] = useState<SystemId | null>(null);
  const [engineView, setEngineView] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [shell, setShell] = useState<ShellLevel>('full');
  const [sound, setSound] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const [panel, setPanel] = useState<'info' | 'list' | 'settings'>('info');
  const [tall, setTall] = useState(false);
  const [failed, setFailed] = useState(false);
  const [stats, setStats] = useState<XrayStats | null>(null);
  const simulation = useSimulation(active && mode === 'simulate');

  // Só o modo Ao vivo pede leituras, pela mesma sessão e fila das outras telas.
  const readingLive = mode === 'live' && connected;
  const sensors = shownLiveSensors(state, state.live.status === 'RUNNING' ? state.live.snapshot : null); // prettier-ignore
  useLiveWhileFocused(service, readingLive);
  useLiveExtrasWhileFocused(
    service,
    readingLive ? (part ? partReadings(part) : tall ? ALL_LIVE_READINGS : []) : [],
  );

  // Scanner ligado num carro em avaliação: o Ao vivo não pode usar as falhas do carro da pessoa.
  const visiting = state.purchaseInspection != null;
  const source = mode === 'diagnostic' ? requested : visiting ? null : own;
  const purchase =
    (mode === 'live' && visiting) ||
    (mode === 'diagnostic' && source !== null && isPurchase(source));
  const carKey = purchase ? PURCHASE_SHAPE : (vehicle?.id ?? NO_CAR_SHAPE);
  const shape = settings.shapes[carKey] ?? DEFAULT_SHAPE;
  // Andando (ou sem velocidade para saber), os números seguem, mas girar, abrir peças, trocar de
  // modo e som esperam o carro parar (ADR 0025).
  const driving = useMoving();
  const moving = driving || trip.status === 'RUNNING';
  const noSpeed =
    mode === 'live' &&
    state.live.status === 'RUNNING' &&
    state.live.snapshot !== null &&
    liveMotion(state.live) === 'UNKNOWN';
  const busy = moving || noSpeed;

  const faults =
    mode === 'explore'
      ? NO_FAULTS
      : mode === 'simulate'
        ? simulatedFaults(simulation.sim, shape)
        : faultsFrom(source?.dtcs ?? [], shape);
  const serious =
    mode === 'explore' || mode === 'simulate' || purchase
      ? []
      : seriousParts(alerts.alerts, alertCarId(state.origin, garage));
  const now = nowMs();
  const findings: readonly Finding[] = (
    mode === 'diagnostic' ? requestedFindings : mode === 'live' && !visiting ? ownFindings : []
  ).map((f) => ({ ...f, parts: f.parts.filter((p) => hasPart(shape, p)) }));
  const found = litParts(findings);
  const input: StateInput = {
    faults,
    serious,
    found,
    now,
    result: mode === 'simulate' ? { finishedAt: now, assessment: SIMULATED_ASSESSMENT } : source,
  };
  const readings: XrayReadings =
    mode === 'simulate'
      ? simulatedReadings(simulation.sim, simulation.now)
      : mode === 'live'
        ? liveReadings(state.live)
        : {};
  const withStates = mode === 'diagnostic' || mode === 'live' || mode === 'simulate';
  const stateOf = withStates ? (id: PartId): PartState => partState(id, input) : null;
  const systems = systemStates(input);
  const stateMap = withStates ? Object.fromEntries(systems.map((s) => [s.id, s.state])) : null;

  // Tela deitada (multimídia, tablet): desenho de um lado, lista do outro.
  const wide = isWide(useWindowDimensions());
  const flat = settings.flat || failed || !canDraw3d() || (wide && oldWebView());
  const hasRpm = readings.ENGINE_RPM?.status === 'OK';
  const scene = buildScene(
    faults,
    readings,
    {
      shape,
      quality: settings.quality,
      effects: settings.effects,
      serious: [...new Set([...serious, ...found.problem])],
      focus: part,
      system,
      view: engineView ? 'engine' : 'car',
      exploded,
      shell,
      recenter,
      sound: sound && hasRpm && !busy,
      paused: !active,
    },
    found.warning,
  );

  const choose = (next: PartId | null) => {
    setPart(next);
    setPanel('info');
  };
  const chooseSystem = (next: SystemId | null) => {
    setSystem(next);
    setPart(null);
    setExploded(false);
    setEngineView(false);
  };
  const changeMode = (simulate: boolean) => {
    setPicked(simulate ? 'simulate' : null);
    setPart(null);
    setSystem(null);
    setSound(false);
    setPanel('info');
    setExploded(false);
    setEngineView(false);
  };
  const simulate = (id: string) => {
    if (!isSimulationId(id)) return;
    simulation.choose(id);
    const code = SIMULATIONS.find((s) => s.id === id)?.code;
    setSystem(null);
    setPart(code ? (partsForDtc(code)[0] ?? null) : id === 'lowFuel' ? 'fuelTank' : null);
    setPanel('info');
  };
  const openFault = (code: string) =>
    router.push({
      pathname: '/falha/[codigo]',
      params:
        verificacao !== undefined && mode === 'diagnostic'
          ? { codigo: code, verificacao }
          : { codigo: code },
    });
  const askAi = (id: PartId) =>
    router.navigate({
      pathname: '/ia',
      params: { foco: `part:${id}` },
    });

  // Os testes de bateria são do carro em uso: não valem para a compra nem para o histórico.
  const testable =
    part !== null &&
    BATTERY_TEST_PARTS.has(part) &&
    ((mode === 'diagnostic' && today && !purchase) || (mode === 'live' && !visiting));
  const lastTest = testable ? batteryFact(car, now) : null;
  const findingRow = (f: Finding) => {
    const tone = statusPalette[LEVEL_TONE[f.level]];
    return (
      <Pressable
        key={f.topic}
        accessibilityRole="button"
        onPress={() => (f.parts[0] ? choose(f.parts[0]) : router.push(f.route))}
        style={styles.code}
        testID={`xray-finding-${f.topic}`}
      >
        <Ionicons name={tone.icon} size={22} color={tone.foreground} />
        <View style={styles.codeText}>
          <AppText variant="bodyStrong">{f.title}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {x.findings.line(f.evidence, formatDateTime(f.at))}
          </AppText>
        </View>
      </Pressable>
    );
  };
  const urgentRows = findings.filter((f) => f.level !== 'warning').map(findingRow);
  const warningRows = findings.filter((f) => f.level === 'warning').map(findingRow);

  const partCodes = part ? faults.codes.filter((c) => c.parts.includes(part)) : [];
  // A falha aberta pelo código precisa existir na verificação: senão é só a peça.
  const checkTime = mode === 'simulate' ? null : (source?.finishedAt ?? null);

  const checkButton = (
    <Button
      label={x.checkCar}
      onPress={() => router.push(connected ? '/diagnostico' : '/conexao')}
      testID="xray-check"
    />
  );
  let content;
  if (busy) {
    content = (
      <>
        <AppText variant="subtitle" accessibilityRole="alert">
          {moving ? x.moving.title : x.moving.noSpeedTitle}
        </AppText>
        <AppText>{mode === 'live' ? x.moving.liveBody : x.moving.body}</AppText>
        {mode === 'live' && connected ? (
          <ReadingGrid requests={LIVE_READINGS.slice(0, 7)} readings={readings} />
        ) : null}
      </>
    );
  } else if (panel === 'settings') {
    content = (
      <SettingsPanel
        settings={settings}
        shape={shape}
        stats={stats}
        canUse3d={canDraw3d() && !failed}
        onShape={(patch) => setCarShape(carKey, patch)}
      />
    );
  } else if (panel === 'list') {
    content = <PartsList system={system} shape={shape} stateOf={stateOf} onPick={choose} />;
  } else if (part) {
    content = (
      <PartPanel
        key={part}
        part={part}
        state={stateOf?.(part) ?? null}
        codes={partCodes}
        findings={findings.filter((f) => f.parts.includes(part))}
        fact={lastTest && x.batteryFact(formatDateTime(lastTest.at), lastTest.values)}
        onTestBattery={testable && !lastTest ? () => router.push('/bateria') : null}
        onOpenFinding={(f) => router.push(f.route)}
        checkedAt={checkTime}
        readings={mode === 'diagnostic' ? (source?.readings ?? {}) : readings}
        source={
          mode === 'simulate'
            ? 'simulated'
            : mode === 'live'
              ? 'live'
              : mode === 'diagnostic' && source
                ? 'check'
                : 'none'
        }
        onOpenFault={mode === 'simulate' ? null : openFault}
        onAskAi={
          mode === 'simulate' || mode === 'explore' || purchase || !vehicle
            ? null
            : () => askAi(part)
        }
        onNext={(step) => setPart(neighbour(part, step, shape))}
      />
    );
  } else if (system) {
    content = (
      <>
        <AppText variant="subtitle" accessibilityRole="header">
          {x.systems[system].name}
        </AppText>
        <AppText>{x.systems[system].role}</AppText>
        {stateMap ? (
          <StatusPill
            tone={STATE_TONE[stateMap[system] as PartState]}
            label={x.states[stateMap[system] as PartState]}
          />
        ) : null}
        <PartsList system={system} shape={shape} stateOf={stateOf} onPick={choose} />
      </>
    );
  } else if (mode === 'live') {
    content = !connected ? (
      <>
        <AppText variant="subtitle" accessibilityRole="header">
          {x.live.offTitle}
        </AppText>
        <AppText>{x.live.offBody}</AppText>
        <Button
          label={x.live.connect}
          onPress={() => router.push('/conexao')}
          testID="xray-connect"
        />
      </>
    ) : (
      <>
        {state.live.status === 'FAILED' ? (
          <AppText accessibilityRole="alert">{x.live.failed}</AppText>
        ) : null}
        {state.live.status === 'RUNNING' && !state.live.snapshot ? (
          <AppText>{x.live.waiting}</AppText>
        ) : null}
        <ReadingGrid requests={tall ? sensors : LIVE_READINGS.slice(0, 7)} readings={readings} />
        <AppText variant="caption" color={colors.textSecondary}>
          {x.live.illustrative}
        </AppText>
      </>
    );
  } else if (mode === 'simulate') {
    const what = x.simulations[simulation.sim.id];
    content = (
      <>
        <AppText variant="subtitle" accessibilityRole="header">
          {what.name}
        </AppText>
        <AppText>{what.what}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {x.simulationNote}
        </AppText>
      </>
    );
  } else if (mode === 'explore') {
    content = (
      <>
        <AppText variant="subtitle" accessibilityRole="header">
          {x.exploreTitle}
        </AppText>
        <AppText>{x.exploreBody}</AppText>
        {checkButton}
        <AppText variant="caption" color={colors.textSecondary}>
          {x.genericNote}
        </AppText>
      </>
    );
  } else if (!source) {
    content = (
      <>
        <AppText variant="subtitle" accessibilityRole="header">
          {findings.length ? x.pointsTitle(findings.length) : x.noDiagnosticTitle}
        </AppText>
        {urgentRows}
        {warningRows}
        <AppText>{x.noDiagnosticBody}</AppText>
        {checkButton}
      </>
    );
  } else {
    content = (
      <>
        <AppText variant="subtitle" accessibilityRole="header">
          {findings.length
            ? x.pointsTitle(faults.codes.length + findings.length)
            : faults.codes.length
              ? x.faultsTitle(faults.codes.length)
              : x.noFaults}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {x.diagnosticAt(formatDateTime(source.finishedAt))}
        </AppText>
        {urgentRows}
        {faults.codes
          .filter((c) => c.parts.length > 0)
          .map(({ code, parts }) => (
            <Pressable
              key={code}
              accessibilityRole="button"
              onPress={() => choose(parts[0] ?? null)}
              style={styles.code}
              testID={`xray-code-${code}`}
            >
              <Ionicons
                name={statusPalette.attention.icon}
                size={22}
                color={statusPalette.attention.foreground}
              />
              <View style={styles.codeText}>
                <AppText variant="bodyStrong">
                  {x.codeLine(code, copy.fault.explain(code)?.title ?? null)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {x.where(
                    parts
                      .slice(0, 4)
                      .map((p) => x.parts[p].name)
                      .join(', '),
                  )}
                </AppText>
              </View>
            </Pressable>
          ))}
        {warningRows}
        {faults.unmapped.length ? (
          <AppText testID="xray-unmapped">{x.unmapped(faults.unmapped.join(', '))}</AppText>
        ) : null}
        {(wide ? [] : groupByState(systems)).map(({ state: s, ids }) => (
          <View key={s} style={styles.systemRow} accessible testID={`xray-state-${s}`}>
            <StatusPill tone={STATE_TONE[s]} label={x.states[s]} />
            <AppText color={colors.textSecondary}>
              {ids.map((id) => x.systems[id].short).join(', ')}
            </AppText>
          </View>
        ))}
        <AppText variant="caption" color={colors.textSecondary}>
          {faults.codes.length
            ? x.stateNotes.attention
            : findings.length
              ? x.stateNotes.problem
              : x.stateNotes.clear}
        </AppText>
      </>
    );
  }

  const name = purchase ? x.purchaseCar : vehicle ? vehicleName(vehicle) : x.genericCar;
  const origin = mode === 'diagnostic' ? (source?.origin ?? state.origin) : state.origin;
  const banner =
    mode === 'simulate' ? (
      <View
        style={[styles.banner, { backgroundColor: statusPalette.simulated.background }]}
        testID="xray-simulation-banner"
      >
        <AppText
          variant="label"
          color={statusPalette.simulated.foreground}
          accessibilityRole="alert"
        >
          {x.simulationBanner}
        </AppText>
      </View>
    ) : mode === 'explore' ? null : (
      <SimulatedDataBanner origin={origin} />
    );
  const actions = busy ? null : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={x.tools.settings}
      accessibilityState={{ selected: panel === 'settings' }}
      onPress={() => setPanel(panel === 'settings' ? 'info' : 'settings')}
      style={styles.icon}
      testID="xray-settings"
    >
      <Ionicons name="settings-outline" size={22} color={colors.text} />
    </Pressable>
  );
  // Fecha sempre no alto do painel: no fim da rolagem, o botão caía atrás da barra do celular.
  const opened = !busy && panel !== 'info';
  const panelHead = opened ? (
    <View style={styles.panelHead}>
      <AppText variant="subtitle" accessibilityRole="header" style={styles.codeText}>
        {panel === 'settings' ? x.settings.title : x.tools.list}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={panel === 'settings' ? x.settings.done : x.closePanel}
        onPress={() => setPanel('info')}
        hitSlop={4}
        style={({ pressed }) => [styles.done, pressed && styles.revOn]}
        testID={panel === 'settings' ? 'xray-settings-done' : 'xray-list-done'}
      >
        {panel === 'settings' ? (
          <AppText variant="bodyStrong" color={colors.textOnPrimary}>
            {x.settings.done}
          </AppText>
        ) : (
          <Ionicons name="close" size={22} color={colors.textOnPrimary} />
        )}
      </Pressable>
    </View>
  ) : null;
  const liveToggle =
    mode === 'simulate' || opened ? null : (
      <LiveToggle
        on={mode === 'live'}
        locked={moving}
        onPress={() => {
          // A mesma vista, com ou sem as leituras: a peça aberta continua aberta.
          setPicked(mode === 'live' ? null : 'live');
          setSound(false);
          setPanel('info');
        }}
      />
    );
  const stage = (
    <View
      style={[styles.stage, opened || tall ? styles.stageSmall : null]}
      pointerEvents={busy ? 'none' : 'auto'}
    >
      {flat ? (
        <XrayFlat system={system} states={stateMap} onSystem={chooseSystem} />
      ) : (
        <>
          <XrayStage
            state={scene}
            onPart={choose}
            onStats={setStats}
            onFail={() => setFailed(true)}
          />
          <View style={styles.motion} pointerEvents="none">
            <AppText variant="caption" color={colors.textSecondary} testID="xray-motion">
              {hasRpm && mode === 'live' ? x.motionLive : x.motionIllustrative}
            </AppText>
          </View>
        </>
      )}
    </View>
  );
  const tools =
    busy || (opened && !wide) ? null : (
      <View style={styles.tools}>
        {flat ? (
          wide ? null : (
            liveToggle
          )
        ) : (
          <>
            <ToolButton
              icon="scan-outline"
              label={x.tools.recenter}
              short={x.tools.short.recenter}
              onPress={() => {
                // Volta ao carro inteiro: solta a peça, o sistema e a vista do motor.
                choose(null);
                setSystem(null);
                setExploded(false);
                setEngineView(false);
                setRecenter((n) => n + 1);
              }}
              testID="xray-recenter"
            />
            <ToolButton
              icon="cog-outline"
              label={x.tools.engine}
              short={x.tools.short.engine}
              on={engineView && !exploded}
              onPress={() => {
                setPart(null);
                setSystem(null);
                setExploded(false);
                setEngineView(!engineView || exploded);
              }}
              testID="xray-view-engine"
            />
            <ToolButton
              icon="git-branch-outline"
              label={x.tools.explode}
              short={x.tools.short.explode}
              on={exploded}
              onPress={() => {
                setPart(null);
                setSystem(null);
                setEngineView(!exploded);
                setExploded(!exploded);
              }}
              testID="xray-explode"
            />
            <ToolButton
              icon="car-outline"
              label={`${x.tools.shell}: ${x.tools.shellLevels[shell]}`}
              short={x.tools.short.shell}
              on={shell !== 'full'}
              onPress={() =>
                setShell(
                  SHELL_LEVELS[(SHELL_LEVELS.indexOf(shell) + 1) % SHELL_LEVELS.length] ?? 'full',
                )
              }
              testID="xray-shell"
            />
            {hasRpm ? (
              <ToolButton
                icon={sound ? 'volume-high-outline' : 'volume-mute-outline'}
                label={x.tools.sound}
                short={x.tools.short.sound}
                on={sound}
                onPress={() => setSound((s) => !s)}
                testID="xray-sound"
              />
            ) : null}
          </>
        )}
        <ToolButton
          icon="list-outline"
          label={x.tools.list}
          short={x.tools.short.list}
          on={panel === 'list'}
          onPress={() => setPanel(panel === 'list' ? 'info' : 'list')}
          testID="xray-list-toggle"
        />
      </View>
    );
  const rev =
    mode === 'simulate' && !busy ? (
      <View style={styles.simulated}>
        <ReadingGrid
          requests={['ENGINE_RPM', 'COOLANT_TEMP', 'CONTROL_MODULE_VOLTAGE']}
          readings={readings}
        />
        <Pressable
          accessibilityRole="button"
          onPressIn={() => simulation.setRevving(true)}
          onPressOut={() => simulation.setRevving(false)}
          style={({ pressed }) => [styles.rev, pressed && styles.revOn]}
          testID="xray-rev"
        >
          <AppText variant="subtitle" color={colors.textOnPrimary}>
            {x.rev}
          </AppText>
        </Pressable>
      </View>
    ) : null;
  const simulations = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.fixed}
      contentContainerStyle={styles.chips}
      accessibilityLabel={x.simulationsLabel}
    >
      {SIMULATIONS.map(({ id }) => (
        <Chip
          key={id}
          label={x.simulations[id].name}
          on={simulation.sim.id === id}
          onPress={() => simulate(id)}
          testID={`xray-sim-${id}`}
        />
      ))}
    </ScrollView>
  );

  if (wide) {
    const overview = !busy && panel === 'info' && !part && !system;
    const grid = <SystemGrid states={stateMap} onSystem={chooseSystem} />;
    return (
      <View
        style={[
          styles.root,
          {
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
        testID="xray-screen"
      >
        {banner}
        <View style={styles.header} testID="xray-wide">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.common.back}
            onPress={goBack}
            style={styles.icon}
          >
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
          <View style={styles.wideHeading}>
            <AppText
              variant="title"
              accessibilityRole="header"
              numberOfLines={1}
              style={styles.wideTitle}
            >
              {x.title}
            </AppText>
            <AppText
              variant="caption"
              color={colors.textSecondary}
              numberOfLines={1}
              testID="xray-car"
            >
              {`${name} · ${connected ? x.connected : x.disconnected}`}
            </AppText>
          </View>
          <ModeTabs mode={mode} locked={moving} onChange={changeMode} style={styles.wideTabs} />
          {actions}
        </View>
        <View style={styles.wideBody}>
          <View style={styles.wideCar}>
            {flat ? (
              <View style={styles.stage} pointerEvents={busy ? 'none' : 'auto'}>
                <WideCar
                  system={part ? systemOf(part) : system}
                  states={stateMap}
                  onSystem={chooseSystem}
                />
              </View>
            ) : (
              stage
            )}
            {liveToggle ? <View style={styles.liveOver}>{liveToggle}</View> : null}
            {tools}
          </View>
          <View style={styles.widePanel}>
            {panelHead}
            <ScrollView
              key={`${mode}-${panel}-${part ?? system ?? 'none'}`}
              contentContainerStyle={styles.wideContent}
            >
              {mode === 'simulate' && !busy ? simulations : null}
              {rev}
              {part || system ? (
                busy || panel !== 'info' ? null : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (!part) setSystem(null);
                      setPart(null);
                    }}
                    style={styles.wideBack}
                    testID="xray-wide-back"
                  >
                    <Ionicons name="arrow-back" size={20} color={colors.accent} />
                    <AppText variant="bodyStrong" color={colors.accent}>
                      {part && system ? x.systems[system].name : x.wideBack}
                    </AppText>
                  </Pressable>
                )
              ) : null}
              {overview && mode === 'explore' ? (
                <>
                  <AppText variant="subtitle" accessibilityRole="header">
                    {x.exploreTitle}
                  </AppText>
                  {checkButton}
                </>
              ) : (
                content
              )}
              {overview ? grid : null}
            </ScrollView>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
      testID="xray-screen"
    >
      {banner}
      <View style={styles.header}>
        <View style={styles.side}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.common.back}
            onPress={goBack}
            hitSlop={8}
            style={styles.icon}
          >
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.heading}>
          <AppText
            variant="title"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.title}
          >
            {x.title}
          </AppText>
          <AppText
            variant="caption"
            color={colors.textSecondary}
            numberOfLines={2}
            style={styles.centered}
            testID="xray-car"
          >
            {`${name} · ${connected ? x.connected : x.disconnected}`}
          </AppText>
        </View>
        <View style={[styles.side, styles.sideRight]}>{actions}</View>
      </View>
      <ModeTabs mode={mode} locked={moving} onChange={changeMode} />
      {liveToggle && flat && busy ? <View style={styles.liveBar}>{liveToggle}</View> : null}
      <View style={styles.stageBox}>
        {stage}
        {liveToggle && !flat ? <View style={styles.liveOver}>{liveToggle}</View> : null}
      </View>
      {tools}
      {busy || opened ? null : mode === 'simulate' ? (
        simulations
      ) : flat || part || tall ? null : (
        <SystemChips
          system={system}
          states={mode === 'diagnostic' && source ? stateMap : null}
          onChange={chooseSystem}
        />
      )}
      {opened ? null : rev}
      <View style={[styles.sheet, { maxHeight: opened ? '66%' : tall ? '56%' : '31%' }]}>
        {panelHead ?? (
          <View style={styles.handleRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tall ? x.collapse : x.expand}
              accessibilityState={{ expanded: tall }}
              onPress={() => setTall(!tall)}
              style={styles.handle}
              testID="xray-expand"
            >
              <Ionicons
                name={tall ? 'chevron-down' : 'chevron-up'}
                size={22}
                color={colors.textSecondary}
              />
            </Pressable>
            {!busy && (part || system) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={x.closePanel}
                onPress={() => {
                  if (!part) setSystem(null);
                  setPart(null);
                }}
                hitSlop={8}
                style={styles.close}
                testID="xray-sheet-close"
              >
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            ) : null}
          </View>
        )}
        <ScrollView
          // Conteúdo novo começa do topo, sem herdar a rolagem do anterior.
          key={`${mode}-${panel}-${part ?? system ?? 'none'}`}
          style={styles.scroll}
          contentContainerStyle={styles.content}
        >
          {content}
        </ScrollView>
      </View>
    </View>
  );
}

/** Na simulação os estados saem do defeito escolhido, como numa verificação completa. */
const SIMULATED_ASSESSMENT: NonNullable<StateInput['result']>['assessment'] = {
  severity: 'UNKNOWN',
  completeness: 'COMPLETE',
  execution: 'COMPLETED',
  incomplete: [],
  milOnWithoutCodes: false,
  milOnCodesUnread: false,
};

/** Uma linha por estado, do mais grave para o menos, em vez de oito linhas quase iguais. */
function groupByState(systems: readonly { id: SystemId; state: PartState }[]) {
  return (Object.keys(x.states) as PartState[])
    .map((state) => ({
      state,
      ids: systems.filter((s) => s.state === state).map((s) => s.id),
    }))
    .filter((g) => g.ids.length > 0);
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  banner: { padding: spacing.sm, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm },
  // Lados da mesma largura: o título fica no meio, como no cabeçalho das outras telas.
  side: { width: touch.minSize, flexDirection: 'row' },
  sideRight: { justifyContent: 'flex-end' },
  heading: { flex: 1, paddingVertical: spacing.xs, alignItems: 'center' },
  title: { fontSize: 18, letterSpacing: 0.7, textAlign: 'center' },
  centered: { textAlign: 'center' },
  icon: {
    width: touch.minSize,
    minHeight: touch.minSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // O desenho é sempre escuro, também no tema claro.
  stage: { flex: 1, minHeight: 160, backgroundColor: '#0E1235', overflow: 'hidden' },
  // Com o painel aberto quem manda é ele: o desenho encolhe em vez de empurrar o painel para
  // fora da tela, atrás dos botões do celular.
  stageSmall: { minHeight: 0 },
  stageBox: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  liveOver: { position: 'absolute', top: spacing.sm, right: spacing.md },
  liveBar: {
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: '#0E1235',
  },
  motion: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  // Faixa própria: por cima do desenho, os botões tapavam o carro e o último sumia.
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingVertical: spacing.xs,
    backgroundColor: '#0E1235',
  },
  fixed: { flexGrow: 0 },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  simulated: { gap: spacing.sm, paddingBottom: spacing.xs },
  rev: {
    minHeight: touch.buttonHeight,
    marginHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    backgroundImage: ctaGradient,
  },
  revOn: { opacity: 0.8 },
  sheet: {
    flexShrink: 1,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  done: {
    minWidth: touch.minSize,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  handleRow: { minHeight: 36, justifyContent: 'center' },
  close: {
    position: 'absolute',
    right: spacing.sm,
    width: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: { minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  wideHeading: { flexShrink: 1, minWidth: 150, maxWidth: 260, paddingRight: spacing.sm },
  wideTitle: { fontSize: 18, letterSpacing: 0.7 },
  wideTabs: { flex: 1, marginHorizontal: spacing.xs, marginBottom: 0 },
  wideBody: { flex: 1, flexDirection: 'row', marginTop: spacing.xs },
  wideCar: { flex: 11 },
  widePanel: { flex: 9 },
  wideContent: { padding: spacing.md, gap: spacing.sm },
  wideBack: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  code: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  codeText: { flex: 1 },
  systemRow: {
    gap: spacing.xs,
    padding: spacing.sm + 4,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
}));
