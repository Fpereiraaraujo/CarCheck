import type { DiagnosticResult, Reading } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { formatNumber, formatShortWhen, nowMs } from '@/design-system/format';
import { PopIn } from '@/design-system/motion';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, type IconName, type StatusTone } from '@/design-system/tokens';

import { readinessView } from './readinessView';
import { summaryMetrics, type SummaryMetric } from './summaryMetrics';

const o = copy.result.overview;

/**
 * Referências genéricas, as mesmas dos alertas (ADR 0014 e central de alertas): 112 °C para o
 * líquido de arrefecimento; 12,0–15,0 V para um sistema de 12 V. Não são do fabricante.
 */
const COOLANT_HIGH = 112;
const VOLT_LOW = 12;
const VOLT_HIGH = 15;

export interface SystemCard {
  key: 'engine' | 'cooling' | 'battery' | 'emissions';
  icon: IconName;
  title: string;
  detail: string;
  chip: string;
  tone: StatusTone;
}

/** Tensão da verificação: a do conector ou, sem ela, a informada pela central. */
export function voltageOf(result: DiagnosticResult): Reading<number> | undefined {
  return value(result.batteryVoltage) !== null
    ? result.batteryVoltage
    : result.readings.CONTROL_MODULE_VOLTAGE;
}

function value(r: Reading<number> | undefined): number | null {
  if (r?.status === 'OK') return r.value;
  if (r?.status === 'STALE') return r.lastValue;
  return null;
}

/** Temperatura do motor com a referência genérica. */
export function coolingCard(r: Reading<number> | undefined): SystemCard {
  const temp = value(r);
  return temp === null
    ? {
        key: 'cooling',
        icon: 'thermometer-outline',
        title: o.cooling,
        detail: o.notRead,
        chip: o.chips.unread,
        tone: 'neutral',
      }
    : {
        key: 'cooling',
        icon: 'thermometer-outline',
        title: o.cooling,
        detail: `${formatNumber(temp, 'celsius')} °C`,
        chip: temp >= COOLANT_HIGH ? o.chips.high : o.chips.normal,
        tone: temp >= COOLANT_HIGH ? 'attention' : 'ok',
      };
}

/** Tensão com a referência genérica de um sistema de 12 V. */
export function batteryCard(r: Reading<number> | undefined): SystemCard {
  const volts = value(r);
  return volts === null
    ? {
        key: 'battery',
        icon: 'battery-half-outline',
        title: o.battery,
        detail: o.notRead,
        chip: o.chips.unread,
        tone: 'neutral',
      }
    : {
        key: 'battery',
        icon: 'battery-half-outline',
        title: o.battery,
        detail: `${formatNumber(volts, 'volt')} V`,
        chip: volts < VOLT_LOW ? o.chips.low : volts > VOLT_HIGH ? o.chips.high : o.chips.normal,
        tone: volts < VOLT_LOW || volts > VOLT_HIGH ? 'attention' : 'ok',
      };
}

/**
 * As 4 linhas do topo do Diagnóstico. Só o que foi lido: o que não respondeu fica "Não lido",
 * nunca "Normal".
 */
export function systemCards(result: DiagnosticResult): SystemCard[] {
  const [codes, mil] = summaryMetrics(result) as [SummaryMetric, SummaryMetric];
  const n = result.dtcs.length;
  const first = result.dtcs[0];
  const engine: SystemCard =
    first !== undefined
      ? {
          key: 'engine',
          icon: 'cog-outline',
          title: o.engine,
          detail: o.codeDetail(
            copy.fault.explain(first.code)?.title ?? copy.result.faultCode(first.code),
            first.code,
            n - 1,
          ),
          chip: o.chips.attention,
          tone: 'attention',
        }
      : mil.tone === 'attention'
        ? {
            key: 'engine',
            icon: 'cog-outline',
            title: o.engine,
            detail: o.milOnNoCodes,
            chip: o.chips.attention,
            tone: 'attention',
          }
        : codes.tone === 'ok'
          ? {
              key: 'engine',
              icon: 'cog-outline',
              title: o.engine,
              detail: o.noCodes,
              chip: o.chips.normal,
              tone: 'ok',
            }
          : {
              key: 'engine',
              icon: 'cog-outline',
              title: o.engine,
              detail: o.notRead,
              chip: o.chips.unread,
              tone: 'neutral',
            };

  const cooling = coolingCard(result.readings.COOLANT_TEMP);
  const battery = batteryCard(voltageOf(result));

  const r = readinessView(result.readiness);
  const emissions: SystemCard =
    !r || r.total === 0
      ? {
          key: 'emissions',
          icon: 'leaf-outline',
          title: o.emissions,
          detail: o.notRead,
          chip: o.chips.unread,
          tone: 'neutral',
        }
      : {
          key: 'emissions',
          icon: 'leaf-outline',
          title: o.emissions,
          detail: o.readinessDetail(r.done, r.total),
          // Teste não concluído não é defeito: azul informativo, nunca amarelo.
          chip: r.incomplete === 0 ? o.chips.ok : o.chips.incomplete,
          tone: r.incomplete === 0 ? 'ok' : 'info',
        };
  return [engine, cooling, battery, emissions];
}

/** Linha fina com brilho (sparkline do cartão de cima). */
function Trend({ values, width }: { values: readonly number[]; width: number }) {
  const h = 56;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => ({
    x: 4 + (i * (width - 8)) / (values.length - 1),
    y: 8 + (1 - (v - min) / span) * (h - 16),
  }));
  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const a = pts[0];
  const b = pts.at(-1);
  return (
    <Svg width={width} height={h}>
      <Polyline points={line} fill="none" stroke="#FF4E63" strokeOpacity={0.3} strokeWidth={6} />
      <Polyline points={line} fill="none" stroke="#FF6B6B" strokeWidth={2} />
      {a ? <Circle cx={a.x} cy={a.y} r={4} fill="#FF5A5F" /> : null}
      {b ? <Circle cx={b.x} cy={b.y} r={4} fill="#FF5A5F" /> : null}
    </Svg>
  );
}

/** Cartão de cima: quantos pontos de atenção, quando e de qual carro, e a tendência. */
export function OverviewHero({
  result,
  title,
  tone,
  icon,
  carName,
  trend,
  children,
}: {
  result: DiagnosticResult;
  title: string;
  tone: StatusTone;
  icon: IconName;
  carName: string | null;
  trend: readonly number[];
  children?: React.ReactNode;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const fg = tone === 'neutral' ? colors.textSecondary : statusPalette[tone].foreground;
  return (
    <View style={styles.big} testID={`severity-${result.assessment.severity}`}>
      <View style={styles.heroHead}>
        <PopIn>
          <View
            style={[
              styles.round,
              { borderColor: `${fg}66`, backgroundColor: `${fg}1F`, boxShadow: `0 0 30px ${fg}40` },
            ]}
          >
            <Ionicons name={icon} size={28} color={fg} importantForAccessibility="no" />
          </View>
        </PopIn>
        <View style={styles.flex}>
          <AppText variant="subtitle" accessibilityRole="header" style={styles.heroTitle}>
            {title}
          </AppText>
          <AppText color={colors.textSecondary}>
            {o.when(formatShortWhen(result.finishedAt, nowMs()), carName)}
          </AppText>
        </View>
      </View>
      {trend.length >= 2 ? (
        <View accessible accessibilityLabel={o.trend}>
          <Trend values={trend} width={300} />
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function SystemRows({ cards }: { cards: readonly SystemCard[] }) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.rows} testID="systems-status">
      {cards.map((c) => {
        const p = statusPalette[c.tone];
        return (
          <View
            key={c.key}
            style={styles.row}
            accessible
            accessibilityLabel={`${c.title}: ${c.detail}. ${c.chip}`}
            testID={`system-${c.key}`}
          >
            <Ionicons
              name={c.icon}
              size={22}
              color={colors.textSecondary}
              importantForAccessibility="no"
            />
            <View style={styles.flex}>
              <AppText variant="bodyStrong" style={styles.rowTitle}>
                {c.title}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {c.detail}
              </AppText>
            </View>
            <View style={[styles.chip, { backgroundColor: p.background }]}>
              <AppText variant="label" color={p.foreground} style={styles.chipText}>
                {c.chip}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** "Ficou com dúvida? Pergunte à IA", com a esfera coral e roxa. */
export function AskAiCard({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${o.aiQuestion}. ${o.aiLink}`}
      onPress={onPress}
      style={({ pressed }) => [styles.help, pressed && styles.pressed]}
      testID="result-ai"
    >
      <View style={styles.orb} importantForAccessibility="no-hide-descendants">
        <Ionicons name="sparkles" size={42} color="#FFFFFF" />
      </View>
      <AppText variant="subtitle" style={styles.question}>
        {o.aiQuestion}
      </AppText>
      <AppText variant="bodyStrong" color="#FF7A7C" style={styles.link}>
        {o.aiLink}
      </AppText>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  flex: { flex: 1 },
  big: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 2 },
  heroTitle: { fontSize: 21, lineHeight: 26, fontWeight: '700' },
  round: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rows: { gap: spacing.sm + 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 4,
    paddingVertical: spacing.md - 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowTitle: { fontSize: 16 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  chipText: { fontWeight: '700' },
  help: {
    minHeight: 124,
    padding: spacing.md + 2,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: '#1E1A55',
    backgroundImage: 'linear-gradient(120deg, #151843 0%, #251C55 60%, #3B1D5C 100%)',
  },
  pressed: { opacity: 0.85 },
  orb: {
    position: 'absolute',
    right: -10,
    top: -8,
    width: 150,
    height: 150,
    borderRadius: 75,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage:
      'radial-gradient(circle at 40% 40%, #FF8A65 0%, #FF4E63 30%, #6D3CFF 62%, rgba(109,60,255,0) 72%)',
  },
  question: { fontSize: 19, lineHeight: 24, maxWidth: '62%' },
  link: { marginTop: spacing.sm + 4 },
}));
