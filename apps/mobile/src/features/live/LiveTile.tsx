import type { LiveRequest, Reading } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Sparkline } from '@/design-system/components';
import { formatNumber, formatReading, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, type IconName } from '@/design-system/tokens';

import { batteryCard, coolingCard } from '../result/DiagnosticOverview';

/**
 * Menor faixa do gráfico, na unidade do sensor: abaixo dela a oscilação normal da leitura
 * pareceria uma grande variação.
 */
const MIN_SPAN: Partial<Record<LiveRequest, number>> = {
  VEHICLE_SPEED: 20,
  ENGINE_RPM: 500,
  COOLANT_TEMP: 10,
  CONTROL_MODULE_VOLTAGE: 1,
  ENGINE_LOAD: 20,
  THROTTLE_POS: 20,
  FUEL_LEVEL: 10,
  INTAKE_AIR_TEMP: 10,
  INTAKE_PRESSURE: 20,
  MAF_FLOW: 5,
  TIMING_ADVANCE: 10,
  BARO_PRESSURE: 5,
  SHORT_FUEL_TRIM_1: 10,
  LONG_FUEL_TRIM_1: 10,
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

/**
 * Indicador do Ao vivo: número grande e o gráfico do último minuto. Temperatura e tensão, que têm
 * referência genérica, dizem por escrito se estão nela. Valor ausente é "—"; valor antigo, apagado.
 */
export function LiveTile({
  request,
  reading,
  trend,
  wide = false,
  dim = false,
  onOpen,
}: {
  request: LiveRequest;
  reading: Reading<number> | undefined;
  trend: readonly (number | null)[];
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
  const judged =
    request === 'COOLANT_TEMP'
      ? coolingCard(reading)
      : request === 'CONTROL_MODULE_VOLTAGE'
        ? batteryCard(reading)
        : null;
  const off = v && judged?.tone === 'attention' ? judged.chip : null;
  // Selo só com leitura atual: um valor antigo não diz como o carro está agora.
  const chip = off ?? (v && !v.stale && !dim && judged?.tone === 'ok' ? judged.chip : null);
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
        {chip ? (
          <AppText
            variant="label"
            color={off ? statusPalette.attention.foreground : statusPalette.ok.foreground}
          >
            {chip}
          </AppText>
        ) : null}
      </View>
      <View style={styles.graph}>
        <Sparkline
          values={trend}
          color={colors.telemetry}
          minSpan={MIN_SPAN[request] ?? 0}
          testID={`live-tile-${request}-trend`}
        />
      </View>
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
  /** Altura reservada: o bloco não pula quando o gráfico começa. */
  graph: { height: 36 },
}));
