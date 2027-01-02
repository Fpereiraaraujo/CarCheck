import type { LiveRequest, Reading } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Sparkline } from '@/design-system/components';
import { gaugeFraction } from '@/design-system/components/Gauge';
import { formatNumber, formatReading, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, type IconName } from '@/design-system/tokens';

import { batteryCard, coolingCard } from '../result/DiagnosticOverview';

/**
 * Escala da barra de cada sensor. `ok` é a referência genérica dos alertas (112 °C; 12 a 15 V);
 * sem `ok`, a barra só mostra o quanto, sem dizer o que é normal, porque não há fonte.
 */
const SCALES: Partial<
  Record<LiveRequest, { min: number; max: number; ok?: readonly [number, number] }>
> = {
  COOLANT_TEMP: { min: 0, max: 130, ok: [0, 112] },
  CONTROL_MODULE_VOLTAGE: { min: 10, max: 16, ok: [12, 15] },
  ENGINE_LOAD: { min: 0, max: 100 },
  THROTTLE_POS: { min: 0, max: 100 },
  FUEL_LEVEL: { min: 0, max: 100 },
};

const ICONS: Partial<Record<LiveRequest, IconName>> = {
  COOLANT_TEMP: 'thermometer-outline',
  CONTROL_MODULE_VOLTAGE: 'flash-outline',
  ENGINE_LOAD: 'barbell-outline',
  THROTTLE_POS: 'footsteps-outline',
  FUEL_LEVEL: 'water-outline',
  INTAKE_AIR_TEMP: 'cloud-outline',
  INTAKE_PRESSURE: 'speedometer-outline',
  MAF_FLOW: 'cloud-outline',
  VEHICLE_SPEED: 'speedometer-outline',
};

/** Valor da leitura para mostrar: atual ou antigo (marcado). Sem valor: null. */
export function shownValue(r: Reading<number> | undefined) {
  if (r?.status === 'OK') return { value: r.value, unit: r.unit, stale: false };
  if (r?.status === 'STALE') return { value: r.lastValue, unit: r.unit, stale: true };
  return null;
}

/** Barra com a faixa de referência pintada e o ponto no valor. Sem valor: só o trilho. */
function RangeBar({ request, value }: { request: LiveRequest; value: number | null }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const s = SCALES[request];
  if (!s) return null;
  const pct = (v: number) => `${Math.round(gaugeFraction(v, s.min, s.max) * 1000) / 10}%` as const;
  const at = value === null ? null : pct(value);
  return (
    <View
      style={styles.track}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {s.ok ? (
        <View
          style={[
            styles.zone,
            {
              left: pct(s.ok[0]),
              right: `${100 - gaugeFraction(s.ok[1], s.min, s.max) * 100}%`,
              backgroundColor: `${statusPalette.ok.foreground}73`,
            },
          ]}
        />
      ) : at ? (
        <View style={[styles.fill, { width: at, backgroundColor: colors.telemetry }]} />
      ) : null}
      {at && s.ok ? (
        <View style={[styles.knob, { left: at, borderColor: colors.surface }]} />
      ) : null}
    </View>
  );
}

/**
 * Indicador do Ao vivo: número grande com barra (quando o sensor tem escala conhecida) ou com o
 * gráfico dos últimos segundos. Valor ausente é "—" e a barra fica vazia; valor antigo, apagado.
 */
export function LiveTile({
  request,
  reading,
  trend,
  graph,
  wide = false,
  dim = false,
  onOpen,
}: {
  request: LiveRequest;
  reading: Reading<number> | undefined;
  trend: readonly (number | null)[];
  /** `bar` cai no gráfico quando o sensor não tem escala. */
  graph: 'bar' | 'line';
  wide?: boolean;
  /** Leitura parada: tudo apagado. */
  dim?: boolean;
  onOpen: (request: LiveRequest) => void;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  // Letra aumentada: o nome quebra em duas linhas e, se for grande, vira um indicador por linha.
  const { fontScale } = useWindowDimensions();
  const label = copy.live.tiles[request];
  const v = shownValue(reading);
  const text = reading ? formatReading(reading).text : copy.common.notRequested;
  const bar = graph === 'bar' && SCALES[request] !== undefined;
  const judged =
    request === 'COOLANT_TEMP'
      ? coolingCard(reading)
      : request === 'CONTROL_MODULE_VOLTAGE'
        ? batteryCard(reading)
        : null;
  const off = v && judged?.tone === 'attention' ? judged.chip : null;
  const range =
    request === 'COOLANT_TEMP' || request === 'CONTROL_MODULE_VOLTAGE'
      ? copy.live.normalRange[request]
      : null;
  return (
    <Pressable
      style={({ pressed }) => [
        styles.tile,
        (wide || fontScale > 1.3) && styles.wide,
        (v?.stale || dim) && styles.stale,
        off ? { borderColor: statusPalette.attention.foreground } : null,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${copy.result.readings[request] ?? label}: ${text}${off ? `. ${off}` : ''}`}
      accessibilityHint={copy.sensor.details}
      onPress={() => onOpen(request)}
      testID={`live-tile-${request}`}
    >
      <View style={styles.head}>
        <Ionicons
          name={ICONS[request] ?? 'pulse-outline'}
          size={16}
          color={colors.accent}
          importantForAccessibility="no"
        />
        <AppText
          variant="label"
          color={colors.textSecondary}
          numberOfLines={fontScale > 1.05 ? 2 : 1}
          style={styles.flex}
        >
          {label}
        </AppText>
        {off ? (
          <AppText variant="label" color={statusPalette.attention.foreground}>
            {off}
          </AppText>
        ) : null}
      </View>
      <View style={styles.valueRow}>
        <AppText variant="metric" color={v ? colors.text : colors.textSecondary}>
          {v ? formatNumber(v.value, v.unit) : '—'}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} style={styles.flex}>
          {v
            ? unitLabel(v.unit)
            : reading?.status === 'UNSUPPORTED'
              ? copy.live.unsupported
              : reading
                ? text
                : ''}
        </AppText>
      </View>
      {bar ? (
        <>
          <RangeBar request={request} value={v?.value ?? null} />
          {range ? (
            <AppText variant="caption" color={colors.textSecondary} style={styles.range}>
              {range}
            </AppText>
          ) : null}
        </>
      ) : (
        <Sparkline values={trend} color={colors.telemetry} testID={`live-tile-${request}-trend`} />
      )}
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 104,
    gap: spacing.xs,
    padding: spacing.md - 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  wide: { flexBasis: '100%' },
  stale: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  track: {
    height: 8,
    marginVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  zone: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.pill },
  fill: { height: '100%', borderRadius: radius.pill },
  knob: {
    position: 'absolute',
    top: -4,
    width: 16,
    height: 16,
    marginLeft: -8,
    borderRadius: 8,
    borderWidth: 3,
    backgroundColor: colors.text,
  },
  range: { fontSize: 12, lineHeight: 16 },
}));
