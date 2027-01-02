import {
  EXPANDED_PID_IDS,
  type ExpandedOutcome,
  type ExpandedPidId,
  type ExpandedSupport,
} from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, SectionTitle } from '@/design-system/components';
import { formatReading, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, type IconName } from '@/design-system/tokens';

const c = copy.expanded;

const GROUPS: readonly {
  id: keyof typeof c.groups;
  icon: IconName;
  ids: readonly ExpandedPidId[];
}[] = [
  { id: 'engine', icon: 'thermometer-outline', ids: ['ENGINE_OIL_TEMP'] },
  {
    id: 'fuel',
    icon: 'flame-outline',
    ids: [
      'FUEL_PRESSURE_GAUGE',
      'FUEL_RAIL_RELATIVE',
      'FUEL_RAIL_GAUGE',
      'ENGINE_FUEL_RATE',
      'ETHANOL_PERCENT',
    ],
  },
  {
    id: 'oxygen',
    icon: 'pulse-outline',
    ids: [
      'OXYGEN_VOLTAGE_1',
      'OXYGEN_VOLTAGE_2',
      'OXYGEN_WIDE_VOLTAGE_RATIO_1',
      'OXYGEN_WIDE_VOLTAGE_RATIO_2',
      'OXYGEN_WIDE_CURRENT_RATIO_1',
      'OXYGEN_WIDE_CURRENT_RATIO_2',
    ],
  },
  {
    id: 'catalyst',
    icon: 'cloud-outline',
    ids: ['CATALYST_B1S1_TEMP', 'CATALYST_B2S1_TEMP', 'CATALYST_B1S2_TEMP', 'CATALYST_B2S2_TEMP'],
  },
  { id: 'hybrid', icon: 'battery-charging-outline', ids: ['HYBRID_REMAINING_LIFE'] },
];

/** Todo parâmetro aparece em algum grupo (conferido em teste). */
export const GROUPED_IDS = GROUPS.flatMap((g) => g.ids);

const STATUS_ICON: Record<ExpandedSupport, IconName> = {
  ADVERTISED: 'checkmark-circle',
  NOT_ADVERTISED: 'remove-circle-outline',
  UNKNOWN: 'help-circle-outline',
};

const NOTES: Partial<Record<ExpandedPidId, string>> = {
  HYBRID_REMAINING_LIFE: c.hybridNote,
  ENGINE_OIL_TEMP: c.oilNote,
};

/** Valor ou motivo curto, para o bloco. Sem leitura, nunca um número. */
function tileText(outcome: ExpandedOutcome | null): string {
  if (outcome?.status !== 'DONE') return c.notRead;
  if (outcome.reading.status !== 'OK') return formatReading(outcome.reading).text;
  const { value, unit } = outcome.reading;
  const decimal = unit === 'volt' || unit === 'none' ? 3 : unit === 'l/h' || unit === 'kpa' ? 2 : 1;
  return `${value.toFixed(decimal).replace('.', ',')} ${unitLabel(unit)}`.trim();
}

/** Por que a leitura não aconteceu, quando o bloco só diz "Não lido". */
const reason = (outcome: ExpandedOutcome | null | undefined): string | null =>
  outcome === undefined || outcome?.status === 'DONE'
    ? null
    : outcome
      ? c.results[outcome.status]
      : c.busy;

/**
 * Os 17 parâmetros em blocos por assunto: o bloco mostra o essencial (valor ou se a central
 * oferece) e o toque abre o nome completo, as notas e a leitura.
 */
export function SensorGroups({
  supportOf,
  outcomes,
  busy,
  selected,
  onSelect,
  readable,
  readLabel,
  onRead,
  noteOf,
}: {
  supportOf: (id: ExpandedPidId) => ExpandedSupport;
  outcomes: Partial<Record<ExpandedPidId, ExpandedOutcome | null>>;
  busy: ExpandedPidId | null;
  selected: ExpandedPidId | null;
  onSelect: (id: ExpandedPidId | null) => void;
  readable: readonly ExpandedPidId[];
  readLabel: string;
  onRead: (id: ExpandedPidId) => void;
  /** Situação na pré-validação, quando há algo a dizer. */
  noteOf: (id: ExpandedPidId) => string | null;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState<Partial<Record<string, boolean>>>({});
  const statusColor = (s: ExpandedSupport) =>
    s === 'ADVERTISED' ? colors.telemetry : colors.textSecondary;

  return (
    <>
      <SectionTitle icon="grid-outline">{c.sensors}</SectionTitle>
      <View style={styles.legend}>
        {(Object.keys(STATUS_ICON) as ExpandedSupport[]).map((s) => {
          const n = EXPANDED_PID_IDS.filter((id) => supportOf(id) === s).length;
          return n ? (
            <View key={s} style={styles.legendItem} accessible>
              <Ionicons name={STATUS_ICON[s]} size={16} color={statusColor(s)} />
              <AppText variant="caption" color={colors.textSecondary}>
                {c.status[s]}: {n}
              </AppText>
            </View>
          ) : null;
        })}
      </View>
      <AppText variant="caption" color={colors.textSecondary}>
        {c.sensorsHint}
      </AppText>
      {GROUPS.map((g) => {
        const offered = g.ids.filter((id) => supportOf(id) === 'ADVERTISED').length;
        const expanded =
          open[g.id] ?? (offered > 0 || g.ids.some((id) => outcomes[id] !== undefined));
        return (
          <View key={g.id} style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                g.ids.every((id) => supportOf(id) === 'UNKNOWN')
                  ? `${c.groups[g.id]}: ${c.gauge.none}`
                  : c.groupLabel(c.groups[g.id], offered, g.ids.length)
              }
              accessibilityState={{ expanded }}
              onPress={() => setOpen({ ...open, [g.id]: !expanded })}
              style={({ pressed }) => [styles.head, pressed && styles.pressed]}
              testID={`expanded-group-${g.id}`}
            >
              <Ionicons
                name={g.icon}
                size={24}
                color={offered ? colors.telemetry : colors.textSecondary}
              />
              <View style={styles.headText}>
                <AppText variant="bodyStrong">{c.groups[g.id]}</AppText>
                <View style={styles.dots}>
                  {g.ids.map((id) => (
                    <View
                      key={id}
                      style={[
                        styles.dot,
                        supportOf(id) === 'ADVERTISED' && { backgroundColor: colors.telemetry },
                      ]}
                    />
                  ))}
                </View>
              </View>
              <AppText variant="label" color={colors.textSecondary}>
                {g.ids.every((id) => supportOf(id) === 'UNKNOWN')
                  ? c.gauge.none
                  : c.groupCount(offered, g.ids.length)}
              </AppText>
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>
            {expanded ? (
              <View style={styles.grid}>
                {g.ids.map((id) => {
                  const support = supportOf(id);
                  const outcome = outcomes[id];
                  const on = selected === id;
                  const read = outcome?.status === 'DONE' && outcome.reading.status === 'OK';
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="button"
                      accessibilityLabel={`${c.labels[id]}: ${
                        outcome === undefined ? c.status[support] : tileText(outcome)
                      }`}
                      accessibilityState={{ expanded: on }}
                      onPress={() => onSelect(on ? null : id)}
                      style={({ pressed }) => [
                        styles.tile,
                        on && styles.tileOn,
                        pressed && styles.pressed,
                      ]}
                      testID={`expanded-${id}`}
                    >
                      <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                        {c.shortLabels[id]}
                      </AppText>
                      {busy === id ? (
                        <View style={styles.state}>
                          <ActivityIndicator size="small" color={colors.telemetry} />
                          <AppText variant="label">{c.reading}</AppText>
                        </View>
                      ) : outcome !== undefined ? (
                        <AppText
                          variant={read ? 'subtitle' : 'label'}
                          color={read ? colors.text : colors.textSecondary}
                        >
                          {tileText(outcome)}
                        </AppText>
                      ) : (
                        <View style={styles.state}>
                          <Ionicons
                            name={STATUS_ICON[support]}
                            size={18}
                            color={statusColor(support)}
                          />
                          <AppText
                            variant="label"
                            color={support === 'ADVERTISED' ? colors.text : colors.textSecondary}
                            style={styles.stateText}
                          >
                            {c.shortStatus[support]}
                          </AppText>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
                {selected && g.ids.includes(selected) ? (
                  <View style={styles.detail} testID={`expanded-detail-${selected}`}>
                    <AppText variant="bodyStrong">{c.labels[selected]}</AppText>
                    {reason(outcomes[selected]) ? (
                      <AppText accessibilityRole="alert">{reason(outcomes[selected])}</AppText>
                    ) : null}
                    <AppText variant="caption" color={colors.textSecondary}>
                      {[c.status[supportOf(selected)], noteOf(selected)].filter(Boolean).join('. ')}
                    </AppText>
                    {NOTES[selected] ? (
                      <AppText variant="caption">{NOTES[selected]}</AppText>
                    ) : null}
                    {readable.includes(selected) ? (
                      <Button
                        label={busy === selected ? c.reading : readLabel}
                        variant="secondary"
                        disabled={busy !== null}
                        onPress={() => onRead(selected)}
                        testID="expanded-read-one"
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  card: { borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden' },
  head: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: { opacity: 0.7 },
  headText: { flex: 1, gap: spacing.xs },
  dots: { flexDirection: 'row', gap: spacing.xs },
  dot: { width: 18, height: 5, borderRadius: radius.pill, backgroundColor: colors.border },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: touch.minSize + 20,
    justifyContent: 'space-between',
    gap: spacing.xs,
    padding: spacing.sm + 4,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.surfaceMuted,
    backgroundColor: colors.surfaceMuted,
  },
  tileOn: { borderColor: colors.telemetry },
  state: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stateText: { flexShrink: 1 },
  detail: { width: '100%', gap: spacing.sm, paddingTop: spacing.sm },
}));
