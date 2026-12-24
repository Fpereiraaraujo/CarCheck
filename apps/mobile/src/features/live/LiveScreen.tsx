import Ionicons from '@expo/vector-icons/Ionicons';
import { ALL_LIVE_READINGS, type LiveRequest, type Reading } from '@carcheck/obd-core';
import { useIsFocused, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, useWindowDimensions, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import {
  AppText,
  Button,
  Card,
  ErrorState,
  MoreInfo,
  NavRow,
  Screen,
  SegmentedTabs,
  Sparkline,
  RoundIconButton,
  StatTile,
} from '@/design-system/components';
import { formatClock, formatNumber, formatReading, nowMs, unitLabel } from '@/design-system/format';
import { readingParts } from '@/design-system/readingParts';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, type IconName } from '@/design-system/tokens';
import { useAlertRules } from '@/obd/alertRules';
import { liveAlerts } from '@/obd/liveAlerts';
import { useObd } from '@/obd/ObdProvider';
import { isLiveExtra, shownLiveSensors } from '@/obd/liveSupport';
import { useKeepAwake } from '@/native/keepAwake';
import { useLiveExtrasWhileFocused, useLiveWhileFocused } from '@/obd/useLiveWhileFocused';
import { useVehicle } from '@/vehicle/vehicle';

import { appendLiveSample, EMPTY_LIVE_HISTORY } from './liveHistory';
import {
  arrangedSensors,
  DEFAULT_LAYOUT_KEY,
  moveSensor,
  resetLayout,
  togglePin,
  useLiveLayout,
} from './liveLayout';
import { alertBody, alertTitle } from './liveAlertText';
import { HeaderIcons } from '../shared/HeaderIcons';
import { RecordingControl } from './RecordingControl';
import { Tachometer } from './Tachometer';

type Mode = 'ESSENTIAL' | 'SPORT' | 'ADVANCED';
type Category = 'ALL' | 'ENGINE' | 'ELECTRIC' | 'EMISSIONS';
const MODES: Mode[] = ['ESSENTIAL', 'SPORT', 'ADVANCED'];
const CATEGORY_OF: Record<LiveRequest, Exclude<Category, 'ALL'>> = {
  ENGINE_RPM: 'ENGINE',
  VEHICLE_SPEED: 'ENGINE',
  COOLANT_TEMP: 'ENGINE',
  ENGINE_LOAD: 'ENGINE',
  THROTTLE_POS: 'ENGINE',
  CONTROL_MODULE_VOLTAGE: 'ELECTRIC',
  INTAKE_AIR_TEMP: 'ENGINE',
  INTAKE_PRESSURE: 'ENGINE',
  MAF_FLOW: 'ENGINE',
  TIMING_ADVANCE: 'ENGINE',
  BARO_PRESSURE: 'ENGINE',
  FUEL_LEVEL: 'ENGINE',
  SHORT_FUEL_TRIM_1: 'EMISSIONS',
  LONG_FUEL_TRIM_1: 'EMISSIONS',
};
const CATEGORIES: readonly Category[] = ['ALL', 'ENGINE', 'ELECTRIC', 'EMISSIONS'];

const clockTime = formatClock;

/** Leituras de rotação por segundo, medidas pelos horários das últimas leituras recebidas. */
export function measuredRate(times: readonly number[]): number | null {
  if (times.length < 3) return null;
  const first = times[0];
  const last = times.at(-1);
  if (first === undefined || last === undefined || last <= first) return null;
  return ((times.length - 1) * 1000) / (last - first);
}

/** Valor da leitura para mostrar: atual ou antigo (marcado). Sem valor: null. */
function shown(r: Reading<number> | undefined) {
  if (r?.status === 'OK') return { value: r.value, unit: r.unit, stale: false };
  if (r?.status === 'STALE') return { value: r.lastValue, unit: r.unit, stale: true };
  return null;
}

/** Botão só de ícone, com área de toque mínima e nome para leitor de tela. */
function IconToggle({
  icon,
  label,
  onPress,
  color,
  disabled = false,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.iconButton, disabled && styles.disabled]}
      testID={testID}
    >
      <Ionicons
        name={icon}
        size={20}
        color={color ?? colors.accent}
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

function MetricCard({
  request,
  reading,
  trend,
  wide = false,
  onOpen,
}: {
  request: LiveRequest;
  reading: Reading<number> | undefined;
  trend: readonly (number | null)[];
  wide?: boolean;
  onOpen: (request: LiveRequest) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const label = copy.live.tiles[request];
  const v = shown(reading);
  const text = reading ? formatReading(reading).text : copy.common.notRequested;
  return (
    <Pressable
      style={({ pressed }) => [
        styles.tile,
        wide && styles.wide,
        v?.stale && styles.stale,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${copy.result.readings[request] ?? label}: ${text}`}
      accessibilityHint={copy.sensor.details}
      onPress={() => onOpen(request)}
      testID={`live-tile-${request}`}
    >
      <AppText variant="label" color={colors.textSecondary} numberOfLines={1}>
        {label}
      </AppText>
      {v ? (
        <View style={styles.valueRow}>
          <AppText variant="metric">{formatNumber(v.value, v.unit)}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {unitLabel(v.unit)}
          </AppText>
        </View>
      ) : (
        <View style={styles.valueRow}>
          <AppText variant="metric" color={colors.textSecondary}>
            —
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={styles.flex}>
            {reading?.status === 'UNSUPPORTED' ? copy.live.unsupported : text}
          </AppText>
        </View>
      )}
      <Sparkline values={trend} color={colors.telemetry} testID={`live-tile-${request}-trend`} />
    </Pressable>
  );
}

/**
 * CarCheck Live (guia visual de 17/12): conta-giros com escala, grade de indicadores e três
 * modos. Lê com o carro parado ou andando (ADR 0025); começa ao abrir a aba e para ao sair dela.
 * Valor ausente nunca vira zero; valor antigo aparece apagado e marcado.
 */
export function LiveScreen() {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { state, service } = useObd();
  const vehicle = useVehicle();
  const { live, connection } = state;
  const connected = connection.step === 'READY';
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>('ESSENTIAL');
  const [category, setCategory] = useState<Category>('ALL');
  const [selected, setSelected] = useState<LiveRequest>('ENGINE_RPM');
  const [editing, setEditing] = useState(false);
  const layoutKey = vehicle?.id ?? DEFAULT_LAYOUT_KEY;
  const layout = useLiveLayout(layoutKey);

  // Aba: lê só enquanto está na tela (sair da aba para a leitura e libera o scanner).
  useLiveWhileFocused(service);
  const focused = useIsFocused();

  const current = live.status === 'RUNNING' ? live.snapshot : null;
  const [frozen, setFrozen] = useState(current);
  if (current && current !== frozen) setFrozen(current);
  const stopped = live.status === 'IDLE';
  const snapshot = current ?? (stopped ? frozen : null);

  const [history, setHistory] = useState(EMPTY_LIVE_HISTORY);
  const [rpmTimes, setRpmTimes] = useState<number[]>([]);
  // Outro carro em uso: os últimos valores e o gráfico eram do anterior.
  const [shownCar, setShownCar] = useState(layoutKey);
  if (shownCar !== layoutKey) {
    setShownCar(layoutKey);
    setFrozen(current);
    setHistory(EMPTY_LIVE_HISTORY);
    setRpmTimes([]);
  } else if (snapshot && snapshot.at !== history.at) {
    setHistory(appendLiveSample(history, snapshot, ALL_LIVE_READINGS));
    const rpm = snapshot.readings.ENGINE_RPM;
    if (rpm?.status === 'OK' && rpm.at !== rpmTimes.at(-1)) {
      setRpmTimes([...rpmTimes, rpm.at].slice(-10));
    }
  }

  // Alertas só com leitura atual (não com a tela congelada depois de parar).
  const alertRules = useAlertRules(layoutKey);
  const alerts = liveAlerts(current, alertRules);
  // A vibração vem da central de alertas, só depois de leituras seguidas (sem alarme por uma
  // leitura isolada).

  const running = live.status === 'RUNNING';
  useKeepAwake('carcheck-live', focused && running);

  const tachSize = Math.min(280, Math.floor(Math.min(width, 640) - 6 * spacing.md));
  const rpm = snapshot?.readings.ENGINE_RPM;
  const rpmShown = shown(rpm);
  const rpmText = rpm ? formatReading(rpm).text : copy.common.notRequested;
  // Sensores que fazem sentido aqui: base sempre; extras (ADR 0010) só se o carro tem.
  const available = shownLiveSensors(state, snapshot);
  const supported = snapshot
    ? ALL_LIVE_READINGS.filter((r) => {
        const s = snapshot.readings[r]?.status;
        return s !== undefined && s !== 'UNSUPPORTED';
      }).length
    : 0;
  const rate = running ? measuredRate(rpmTimes) : null;
  // Avançado: ordem personalizada; sem suporte vai para o fim (fora da edição), sem repetir vazio.
  const arranged = arrangedSensors(layout).filter(
    (r) => available.includes(r) && (category === 'ALL' || CATEGORY_OF[r] === category),
  );
  const categories = CATEGORIES.filter(
    (c) => c === 'ALL' || available.some((r) => CATEGORY_OF[r] === c),
  );
  const listed = editing
    ? arranged
    : [
        ...arranged.filter((r) => snapshot?.readings[r]?.status !== 'UNSUPPORTED'),
        ...arranged.filter((r) => snapshot?.readings[r]?.status === 'UNSUPPORTED'),
      ];

  // Esportivo: os fixados no Avançado (até 4) ou, sem fixados, carga, acelerador e admissão.
  const pinnedForSport = layout.pinned.filter(
    (r) => r !== 'ENGINE_RPM' && r !== 'VEHICLE_SPEED' && available.includes(r),
  );
  const sportTiles: LiveRequest[] = pinnedForSport.length
    ? pinnedForSport.slice(0, 4)
    : [
        'ENGINE_LOAD',
        'THROTTLE_POS',
        available.includes('INTAKE_PRESSURE') ? 'INTAKE_PRESSURE' : 'COOLANT_TEMP',
        available.includes('INTAKE_AIR_TEMP') ? 'INTAKE_AIR_TEMP' : 'CONTROL_MODULE_VOLTAGE',
      ];
  // Só os extras que estão na tela entram no rodízio do scanner.
  useLiveExtrasWhileFocused(
    service,
    mode === 'SPORT' ? sportTiles : mode === 'ADVANCED' ? listed : [],
  );
  const dropped = service.droppedLiveExtras();

  const openSensor = (r: LiveRequest) =>
    router.push({ pathname: '/sensor/[id]', params: { id: r } });

  const tach = (size: number) => (
    <View testID="live-gauges">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${copy.result.readings.ENGINE_RPM}: ${rpmText}`}
        accessibilityHint={copy.sensor.details}
        onPress={() => openSensor('ENGINE_RPM')}
        testID="live-gauges-open"
      >
        <Tachometer
          value={rpmShown?.value ?? null}
          size={size}
          valueText={rpmShown ? formatNumber(rpmShown.value, rpmShown.unit) : '—'}
          unitText={rpmShown ? copy.live.rpmUnitLong : rpmText}
          caption={copy.live.rpmCaption}
          stale={!running || (rpmShown?.stale ?? false)}
          accessibilityLabel={`${copy.result.readings.ENGINE_RPM}: ${rpmText}`}
          testID="live-ENGINE_RPM"
        />
      </Pressable>
    </View>
  );
  /** Bloco da fileira de 3 do Essencial (estilo de 21/12). */
  const stat = (r: LiveRequest, icon: IconName, label: string, unit: string) => {
    const parts = readingParts(snapshot?.readings[r], unit);
    return (
      <StatTile
        key={r}
        icon={icon}
        label={label}
        value={parts.value}
        unit={parts.unit === 'V' ? copy.home.volts : parts.unit}
        dim={!parts.available || parts.stale || !running}
        onPress={() => openSensor(r)}
        testID={`live-tile-${r}`}
      />
    );
  };
  const card = (r: LiveRequest, wide = false) =>
    snapshot ? (
      <MetricCard
        key={r}
        request={r}
        reading={snapshot.readings[r]}
        trend={history.series[r] ?? []}
        wide={wide}
        onOpen={openSensor}
      />
    ) : null;

  const canStop = connected && running;
  const canResume = connected && !canStop && live.status !== 'FAILED';
  const scannerText = connected
    ? copy.live.scannerState(connection.device.name, state.mode === 'DEMO')
    : copy.live.statusOffline;
  const updatedText = snapshot
    ? running && nowMs() - snapshot.at < 3000
      ? copy.live.justNow
      : clockTime(snapshot.at)
    : '—';
  const controls = (
    <View style={styles.controls} testID="live-controls">
      <View style={styles.kv}>
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.live.scannerLabel}
        </AppText>
        <AppText variant="bodyStrong" numberOfLines={2} testID="live-status">
          {scannerText}
        </AppText>
      </View>
      {canStop || canResume ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={canStop ? copy.live.stop : copy.live.resume}
          onPress={() => (canStop ? service.stopLive() : service.startLive())}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
          testID="live-toggle"
        >
          <Ionicons
            name={canStop ? 'pause' : 'play'}
            size={28}
            color="#FF5A5F"
            importantForAccessibility="no"
          />
        </Pressable>
      ) : (
        <View style={styles.roundSpacer} />
      )}
      <View style={[styles.kv, styles.kvRight]}>
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.live.updatedLabel}
        </AppText>
        <AppText variant="bodyStrong" style={styles.right}>
          {updatedText}
        </AppText>
      </View>
    </View>
  );

  let body;
  if (live.status === 'FAILED') {
    body = <ErrorState situation={live.code} onAction={() => router.push('/conexao')} />;
  } else if (!connected) {
    // Sem scanner, a tela já mostra o painel, apagado e com traços (nunca zero): a pessoa vê o
    // que vai aparecer e tem um passo só, conectar.
    body = (
      <View style={styles.idle} testID="live-idle">
        <Tachometer
          value={null}
          size={tachSize}
          valueText="—"
          unitText={copy.live.rpmUnitLong}
          caption={copy.live.rpmCaption}
          stale
          accessibilityLabel={`${copy.result.readings.ENGINE_RPM}: ${copy.common.notRequested}`}
          testID="live-idle-rpm"
        />
        <View style={styles.row3}>
          <StatTile icon="thermometer-outline" label={copy.home.engine} value="—" dim />
          <StatTile icon="flash-outline" label={copy.home.battery} value="—" dim />
          <StatTile
            icon="speedometer-outline"
            label={copy.live.tiles.VEHICLE_SPEED}
            value="—"
            dim
          />
        </View>
        <AppText color={colors.textSecondary} style={styles.idleText}>
          {copy.live.notConnected}
        </AppText>
        <Button
          label={copy.live.connect}
          icon="bluetooth"
          onPress={() => router.push('/conexao')}
          testID="live-connect"
        />
      </View>
    );
  } else {
    body = (
      <>
        {alerts.map((a) => (
          <Card
            key={a.id}
            testID={`live-alert-${a.id}`}
            style={[
              styles.warn,
              {
                borderColor: statusPalette[a.tone].foreground,
                backgroundColor: statusPalette[a.tone].background,
              },
            ]}
          >
            <AppText variant="subtitle" accessibilityRole="alert">
              {alertTitle(a)}
            </AppText>
            <AppText>{alertBody(a)}</AppText>
          </Card>
        ))}
        {snapshot ? (
          <>
            {mode === 'ESSENTIAL' ? (
              <>
                {tach(tachSize)}
                <View style={styles.row3} testID="live-grid">
                  {stat('COOLANT_TEMP', 'thermometer-outline', copy.home.engine, '°C')}
                  {stat('CONTROL_MODULE_VOLTAGE', 'flash-outline', copy.home.battery, 'volts')}
                  {stat(
                    'VEHICLE_SPEED',
                    'speedometer-outline',
                    copy.live.tiles.VEHICLE_SPEED,
                    'km/h',
                  )}
                </View>
              </>
            ) : null}
            {mode === 'SPORT' ? (
              <>
                {tach(Math.min(tachSize + 20, 300))}
                <View style={styles.grid} testID="live-grid">
                  {card('VEHICLE_SPEED', true)}
                  {sportTiles.map((r) => card(r))}
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  {copy.live.sportPick}
                </AppText>
              </>
            ) : null}
            {mode === 'ADVANCED' ? (
              <>
                <SegmentedTabs
                  label={copy.live.categories.ALL}
                  options={categories.map((c) => ({
                    value: c,
                    label: copy.live.categories[c],
                  }))}
                  value={category}
                  onChange={(c) => {
                    setCategory(c);
                    // O gráfico acompanha o filtro: sensor fora da lista dá lugar ao primeiro dela.
                    if (c !== 'ALL' && CATEGORY_OF[selected] !== c) {
                      const first = arrangedSensors(layout).find(
                        (r) => available.includes(r) && CATEGORY_OF[r] === c,
                      );
                      if (first) setSelected(first);
                    }
                  }}
                  testID="live-categories"
                />
                <Card testID="live-chart">
                  <View style={styles.chartHead}>
                    <AppText variant="bodyStrong">{copy.live.tiles[selected]}</AppText>
                    <AppText variant="subtitle" color={colors.telemetry}>
                      {snapshot.readings[selected]
                        ? formatReading(snapshot.readings[selected]).text
                        : copy.common.notRequested}
                    </AppText>
                  </View>
                  <Sparkline
                    values={history.series[selected] ?? []}
                    color={colors.telemetry}
                    height={120}
                  />
                  <AppText variant="caption" color={colors.textSecondary}>
                    {copy.live.chartHint}
                  </AppText>
                  <NavRow
                    icon="stats-chart"
                    title={copy.sensor.details}
                    subtitle={copy.live.tiles[selected]}
                    onPress={() => openSensor(selected)}
                    testID="live-chart-open"
                  />
                </Card>
                <Card testID="live-grid">
                  <View style={styles.listHead}>
                    <AppText variant="label" color={colors.textSecondary} style={styles.flex}>
                      {copy.live.sensorsCount(listed.length)}
                    </AppText>
                    {editing ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => resetLayout(layoutKey)}
                        hitSlop={8}
                        testID="live-layout-reset"
                      >
                        <AppText variant="caption" color={colors.accent}>
                          {copy.live.layout.reset}
                        </AppText>
                      </Pressable>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: editing }}
                      onPress={() => setEditing(!editing)}
                      hitSlop={8}
                      style={styles.editToggle}
                      testID="live-layout-edit"
                    >
                      <Ionicons
                        name={editing ? 'checkmark' : 'options-outline'}
                        size={16}
                        color={colors.accent}
                        importantForAccessibility="no"
                      />
                      <AppText variant="caption" color={colors.accent}>
                        {editing ? copy.live.layout.done : copy.live.layout.edit}
                      </AppText>
                    </Pressable>
                  </View>
                  {editing ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {copy.live.layout.hint}
                    </AppText>
                  ) : null}
                  {listed.map((r, index) => {
                    const reading = snapshot.readings[r];
                    const f = reading ? formatReading(reading) : null;
                    const unsupported = reading?.status === 'UNSUPPORTED';
                    const pinned = layout.pinned.includes(r);
                    const at =
                      reading?.status === 'OK'
                        ? clockTime(reading.at)
                        : reading?.status === 'STALE'
                          ? clockTime(reading.lastAt)
                          : null;
                    const name = copy.live.tiles[r];
                    if (editing) {
                      const prev = listed[index - 1];
                      const next = listed[index + 1];
                      const canUp = !!prev && layout.pinned.includes(prev) === pinned;
                      const canDown = !!next && layout.pinned.includes(next) === pinned;
                      return (
                        <View key={r} style={styles.sensorRow} testID={`live-edit-${r}`}>
                          <AppText variant="bodyStrong" style={styles.flex}>
                            {name}
                          </AppText>
                          <IconToggle
                            icon={pinned ? 'star' : 'star-outline'}
                            label={
                              pinned ? copy.live.layout.unpin(name) : copy.live.layout.pin(name)
                            }
                            onPress={() => togglePin(layoutKey, r)}
                            color={pinned ? colors.accent : colors.textSecondary}
                            testID={`live-pin-${r}`}
                          />
                          <IconToggle
                            icon="chevron-up"
                            label={copy.live.layout.up(name)}
                            onPress={() => moveSensor(layoutKey, r, -1)}
                            disabled={!canUp}
                            testID={`live-up-${r}`}
                          />
                          <IconToggle
                            icon="chevron-down"
                            label={copy.live.layout.down(name)}
                            onPress={() => moveSensor(layoutKey, r, 1)}
                            disabled={!canDown}
                            testID={`live-down-${r}`}
                          />
                        </View>
                      );
                    }
                    return (
                      <Pressable
                        key={r}
                        accessibilityRole="button"
                        accessibilityLabel={`${copy.result.readings[r] ?? r}: ${
                          unsupported
                            ? copy.live.unsupported
                            : (f?.text ?? copy.common.notRequested)
                        }`}
                        onPress={() => setSelected(r)}
                        style={[
                          styles.sensorRow,
                          r === selected && styles.sensorSelected,
                          unsupported && styles.unsupported,
                        ]}
                        testID={`live-row-${r}`}
                      >
                        <View style={styles.flex}>
                          <View style={styles.nameRow}>
                            {pinned ? (
                              <Ionicons
                                name="star"
                                size={12}
                                color={colors.accent}
                                importantForAccessibility="no"
                              />
                            ) : null}
                            <AppText variant="bodyStrong">{name}</AppText>
                          </View>
                          <AppText variant="caption" color={colors.textSecondary}>
                            {unsupported
                              ? copy.live.unsupported
                              : isLiveExtra(r) && dropped.includes(r)
                                ? copy.live.droppedExtra
                                : at
                                  ? `${copy.live.source} · ${at}`
                                  : copy.live.source}
                          </AppText>
                        </View>
                        <AppText
                          variant="bodyStrong"
                          color={f?.available ? colors.telemetry : colors.textSecondary}
                        >
                          {unsupported ? '—' : (f?.text ?? copy.common.notRequested)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </Card>
              </>
            ) : null}
            <View style={styles.freshness}>
              <AppText
                variant="caption"
                color={running ? colors.telemetry : colors.textSecondary}
                testID={stopped ? 'live-frozen' : undefined}
                style={styles.flex}
              >
                {stopped
                  ? copy.live.frozenAt(clockTime(snapshot.at))
                  : running
                    ? `● ${copy.live.updatedAt(clockTime(snapshot.at))}`
                    : `${copy.live.lastValid} · ${clockTime(snapshot.at)}`}
              </AppText>
              <AppText variant="caption" color={colors.accent}>
                {copy.live.sensorsCount(supported)}
              </AppText>
            </View>
            {rate !== null ? (
              <AppText variant="caption" color={colors.textSecondary} testID="live-rate">
                {copy.live.rate(rate.toFixed(1).replace('.', ','))}
              </AppText>
            ) : null}
          </>
        ) : running ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
            <AppText color={colors.textSecondary}>{copy.live.starting}</AppText>
          </View>
        ) : (
          <AppText color={colors.textSecondary}>{copy.live.stoppedBody}</AppText>
        )}
        {controls}
        <SegmentedTabs
          label={copy.live.modesLabel}
          options={MODES.map((m) => ({ value: m, label: copy.live.modes[m] }))}
          value={mode}
          onChange={setMode}
          testID="live-modes"
        />
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.live.introShort}
        </AppText>
        <MoreInfo text={copy.live.intro} testID="live-more-info" />
        <RecordingControl origin={state.origin} canStart={connected} />
        <NavRow
          icon="phone-landscape-outline"
          title={copy.hud.open}
          subtitle={copy.hud.openHint}
          onPress={() => router.push('/hud')}
          testID="live-hud"
        />
      </>
    );
  }

  if (state.purchaseInspection) {
    return (
      <Screen origin={state.origin} inTabs testID="live-screen">
        <Card>
          <AppText>{copy.purchase.inspectionAlert}</AppText>
          <Button label={copy.purchase.backToReport} onPress={() => router.push('/comprar')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen origin={state.origin} inTabs testID="live-screen">
      <View style={styles.topBar}>
        <HeaderIcons testID="live-ai" />
        <RoundIconButton
          icon="car-sport-outline"
          label={
            vehicle ? copy.vehicleHero.open(vehicle.model || vehicle.make) : copy.vehicleHero.empty
          }
          onPress={() => router.push('/meu-carro')}
          testID="live-car"
        />
      </View>
      <AppText variant="title" accessibilityRole="header" style={styles.title}>
        {copy.tabs.live}
      </AppText>
      {body}
      <View style={styles.more}>
        <AppText variant="subtitle" accessibilityRole="header">
          {copy.liveMore.title}
        </AppText>
        <NavRow
          icon="analytics-outline"
          title={copy.expanded.title}
          subtitle={copy.expanded.subtitle}
          onPress={() => router.push('/diagnostico-expandido')}
          testID="live-expanded-diagnostic"
        />
        <NavRow
          icon="recording-outline"
          title={copy.liveMore.recordings.title}
          subtitle={copy.liveMore.recordings.subtitle}
          onPress={() => router.push('/sessoes')}
          testID="live-recordings"
        />
        <NavRow
          icon="stopwatch-outline"
          title={copy.liveMore.performance.title}
          subtitle={copy.liveMore.performance.subtitle}
          onPress={() => router.push('/desempenho')}
          testID="live-performance"
        />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, statusPalette }) => ({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { textAlign: 'center', fontSize: 22, letterSpacing: 2 },
  row3: { flexDirection: 'row', gap: spacing.sm + 2 },
  idle: { gap: spacing.md, alignItems: 'stretch' },
  idleText: { textAlign: 'center' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  kv: { flex: 1, gap: 2 },
  kvRight: { alignItems: 'flex-end' },
  right: { textAlign: 'right' },
  round: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,90,95,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,90,95,0.35)',
  },
  roundSpacer: { width: 66, height: 66 },
  more: { gap: spacing.sm, marginTop: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 110,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  wide: { flexBasis: '100%' },
  stale: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  flex: { flex: 1 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  warn: {
    borderColor: statusPalette.attention.foreground,
    backgroundColor: statusPalette.attention.background,
  },
  freshness: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  chartHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sensorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderRadius: radius.sm,
  },
  sensorSelected: { backgroundColor: colors.primarySoft },
  unsupported: { opacity: 0.6 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  editToggle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconButton: {
    width: touch.minSize,
    height: touch.minSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.3 },
}));
