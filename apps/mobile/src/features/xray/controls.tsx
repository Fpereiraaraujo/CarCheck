import type { PartId, SystemId, VehicleShape } from '@carcheck/car-xray';
import { SYSTEM_IDS, systemOf } from '@carcheck/car-xray';
import type { LiveRequest, Reading } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { formatReading } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, type IconName } from '@/design-system/tokens';

import { STATE_TONE, visibleParts, type PartState, type XrayMode } from './model';

const x = copy.xray;
/** A faixa dos botões acompanha o desenho, sempre escuro, também no tema claro. */
const TOOL_TEXT = '#F3F4FF';

/**
 * Dois lugares, não quatro telas: o carro da pessoa (última verificação ou só as peças, conforme
 * o que existir) e a simulação de defeitos. "Ao vivo" é um botão por cima do carro.
 */
export function ModeTabs({
  mode,
  locked,
  onChange,
  style,
}: {
  mode: XrayMode;
  style?: StyleProp<ViewStyle>;
  /** Carro andando: nada de trocar de modo. */
  locked: boolean;
  onChange: (simulate: boolean) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const tab = (simulate: boolean, icon: IconName, label: string, testID: string) => {
    const on = (mode === 'simulate') === simulate;
    const color = on ? colors.text : colors.textSecondary;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: on, disabled: locked }}
        disabled={locked}
        onPress={() => onChange(simulate)}
        style={[styles.tab, on && styles.tabOn, locked && styles.locked]}
        testID={testID}
      >
        <Ionicons name={icon} size={18} color={color} />
        <AppText variant="label" color={color} numberOfLines={1} style={styles.tabText}>
          {label}
        </AppText>
      </Pressable>
    );
  };
  return (
    <View
      style={[styles.tabs, style]}
      accessibilityRole="tablist"
      accessibilityLabel={x.modesLabel}
    >
      {tab(false, 'car-sport-outline', x.modes.car, 'xray-mode-car')}
      {tab(true, 'flask-outline', x.modes.simulate, 'xray-mode-simulate')}
    </View>
  );
}

/** Liga as leituras reais por cima do mesmo desenho. */
export function LiveToggle({
  on,
  locked,
  onPress,
}: {
  on: boolean;
  locked: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const color = on ? colors.textOnPrimary : colors.text;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={x.liveToggle}
      accessibilityState={{ checked: on, disabled: locked }}
      disabled={locked}
      onPress={onPress}
      hitSlop={4}
      style={[styles.live, on && styles.toolOn, locked && styles.locked]}
      testID="xray-live-toggle"
    >
      <Ionicons name="pulse-outline" size={18} color={color} />
      <AppText variant="label" color={color}>
        {x.liveToggle}
      </AppText>
    </Pressable>
  );
}

/** Botão do desenho: ícone e nome curto; o nome completo vai para o leitor de tela. */
export function ToolButton({
  icon,
  label,
  short,
  on = false,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  short: string;
  on?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={styles.tool}
      testID={testID}
    >
      <View style={[styles.toolIcon, on && styles.toolOn]}>
        <Ionicons name={icon} size={20} color={on ? colors.textOnPrimary : TOOL_TEXT} />
      </View>
      <AppText
        variant="caption"
        color={TOOL_TEXT}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.toolText}
      >
        {short}
      </AppText>
    </Pressable>
  );
}

export function Chip({
  label,
  on,
  dot,
  onPress,
  testID,
  hint,
}: {
  label: string;
  on: boolean;
  /** Estado da região, em cor; o texto do estado vai no `hint`. */
  dot?: PartState | undefined;
  hint?: string | undefined;
  onPress: () => void;
  testID: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={hint ? `${label}: ${hint}` : label}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
      testID={testID}
    >
      {dot ? (
        <Ionicons
          name={statusPalette[STATE_TONE[dot]].icon}
          size={16}
          color={on ? colors.textOnPrimary : statusPalette[STATE_TONE[dot]].foreground}
        />
      ) : null}
      <AppText variant="label" color={on ? colors.textOnPrimary : colors.text} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function SystemChips({
  system,
  states,
  onChange,
}: {
  system: SystemId | null;
  states: Partial<Record<SystemId, PartState>> | null;
  onChange: (system: SystemId | null) => void;
}) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipsRow}
      contentContainerStyle={styles.chips}
      accessibilityLabel={x.systemsLabel}
    >
      <Chip
        label={x.allSystems}
        on={system === null}
        onPress={() => onChange(null)}
        testID="xray-system-all"
      />
      {SYSTEM_IDS.map((id) => {
        const state = states?.[id];
        return (
          <Chip
            key={id}
            label={x.systems[id].short}
            on={system === id}
            dot={state}
            hint={state ? x.states[state] : undefined}
            onPress={() => onChange(system === id ? null : id)}
            testID={`xray-system-${id}`}
          />
        );
      })}
    </ScrollView>
  );
}

const reasonOf = (r: Reading<number> | undefined): string => {
  if (!r || r.status === 'NOT_REQUESTED') return x.live.notRequested;
  if (r.status === 'UNSUPPORTED') return x.live.unsupported;
  if (r.status === 'STALE') return x.live.stale;
  return r.status === 'OK' ? '' : x.live.noAnswer;
};

/** Leituras em blocos: valor grande, nome embaixo e o motivo quando não há valor. */
export function ReadingGrid({
  requests,
  readings,
  note,
}: {
  requests: readonly LiveRequest[];
  readings: Partial<Record<LiveRequest, Reading<number>>>;
  /** Texto do valor válido (ex.: quando foi lido). */
  note?: (r: Extract<Reading<number>, { status: 'OK' }>) => string | null;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.grid}>
      {requests.map((id) => {
        const r = readings[id];
        const ok = r?.status === 'OK';
        const value = ok ? formatReading(r).text : '—';
        const reason = ok ? note?.(r) : reasonOf(r);
        return (
          <View
            key={id}
            style={styles.cell}
            accessible
            accessibilityLabel={[`${x.readings[id]}: ${ok ? value : ''}`, reason]
              .filter(Boolean)
              .join('. ')}
            testID={`xray-reading-${id}`}
          >
            <AppText
              variant="subtitle"
              color={ok ? colors.text : colors.textSecondary}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {value}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {x.readings[id]}
            </AppText>
            {reason ? (
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                {reason}
              </AppText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Todas as peças em texto: alternativa ao 3D para leitor de tela e celular lento. */
export function PartsList({
  system,
  shape,
  stateOf,
  onPick,
}: {
  system: SystemId | null;
  shape: VehicleShape;
  stateOf: ((part: PartId) => PartState) | null;
  onPick: (part: PartId) => void;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  return (
    <View testID="xray-list">
      {SYSTEM_IDS.filter((id) => system === null || id === system).map((id) => (
        <View key={id} style={styles.group}>
          <AppText variant="subtitle" accessibilityRole="header">
            {x.systems[id].name}
          </AppText>
          {visibleParts(id, shape).map((part) => {
            const state = stateOf?.(part);
            const marked = state === 'serious' || state === 'attention' || state === 'pending';
            return (
              <Pressable
                key={part}
                accessibilityRole="button"
                accessibilityLabel={
                  state ? `${x.parts[part].name}: ${x.states[state]}` : x.parts[part].name
                }
                onPress={() => onPick(part)}
                style={styles.item}
                testID={`xray-item-${part}`}
              >
                <AppText style={styles.itemName}>{x.parts[part].name}</AppText>
                {state && marked ? (
                  <AppText
                    variant="caption"
                    color={statusPalette[STATE_TONE[state]].foreground}
                    numberOfLines={1}
                  >
                    {x.states[state]}
                  </AppText>
                ) : null}
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export const systemName = (part: PartId): string => x.systems[systemOf(part)].name;

const useStyles = makeStyles(({ colors }) => ({
  tabs: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabOn: { backgroundColor: colors.background, borderColor: colors.border },
  locked: { opacity: 0.5 },
  tabText: { flexShrink: 1 },
  live: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  tool: {
    flex: 1,
    maxWidth: 88,
    minHeight: touch.minSize,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  // Seis botões na largura do celular: "Desmontar" precisa caber inteiro.
  toolText: { fontSize: 12 },
  toolIcon: {
    width: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: 'rgba(125, 140, 255, 0.18)',
  },
  // Ligado em coral, como os filtros do resto do app (sem pílula branca).
  toolOn: { backgroundColor: colors.primary },
  chipsRow: { flexGrow: 0 },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  chip: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  cell: { width: '33.33%', alignItems: 'center', paddingHorizontal: 2 },
  group: { paddingTop: spacing.sm, paddingBottom: spacing.md },
  item: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemName: { flex: 1 },
}));
