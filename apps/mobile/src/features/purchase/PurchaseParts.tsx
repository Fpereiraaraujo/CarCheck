import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch, type IconName } from '@/design-system/tokens';

import { comparePrice, formatBrlMinor, parseBrlMinor } from './marketPrice';
import type { CheckAnswer } from './purchaseReport';

const p = copy.purchase;

/** Várias linhas num cartão só, separadas por um fio (em vez de um cartão por linha). */
export function RowList({ children, testID }: { children: ReactNode; testID?: string }) {
  const styles = useStyles();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.list} testID={testID}>
      {rows.map((row, i) => (
        <Fragment key={row.key ?? i}>
          {i > 0 ? <View style={styles.divider} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

/** Linha tocável: ícone de linha, título, apoio e um sinal à direita. */
export function ListRow({
  icon,
  iconColor,
  title,
  subtitle,
  value,
  trailing = 'chevron-forward',
  below,
  disabled = false,
  selected,
  onPress,
  testID,
}: {
  icon: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string | undefined;
  value?: string | undefined;
  trailing?: IconName | null;
  below?: ReactNode;
  disabled?: boolean;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value].filter(Boolean).join('. ')}
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        pressed && styles.pressed,
        disabled && !selected && styles.disabled,
      ]}
    >
      <Ionicons
        name={icon}
        size={24}
        color={iconColor ?? colors.textSecondary}
        importantForAccessibility="no"
      />
      <View style={styles.rowText}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {subtitle}
          </AppText>
        ) : null}
        {below}
      </View>
      {value ? (
        <AppText variant="label" color={colors.textSecondary} style={styles.value}>
          {value}
        </AppText>
      ) : null}
      {trailing ? (
        <Ionicons
          name={trailing}
          size={18}
          color={selected ? colors.accent : colors.textSecondary}
          importantForAccessibility="no"
        />
      ) : null}
    </Pressable>
  );
}

/** Um traço por pergunta. A cor repete o que o texto ao lado já diz. */
export function AnswerTrack({
  answers,
  current = -1,
  size = 'md',
}: {
  answers: readonly (CheckAnswer | null)[];
  /** Pergunta aberta agora (traço claro). */
  current?: number;
  size?: 'sm' | 'md';
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const color = (a: CheckAnswer | null, i: number) =>
    a === 'GOOD'
      ? statusPalette.ok.foreground
      : a === 'BAD'
        ? statusPalette.attention.foreground
        : a === 'NA'
          ? colors.textSecondary
          : i === current
            ? colors.text
            : colors.border;
  return (
    <View
      style={[styles.track, size === 'sm' && styles.trackSmall]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {answers.map((a, i) => (
        <View
          key={i}
          style={[
            styles.segment,
            { height: size === 'sm' ? 3 : 5, backgroundColor: color(a, i) },
            size === 'sm' && styles.segmentSmall,
          ]}
        />
      ))}
    </View>
  );
}

/** Resposta em linha inteira, fácil de acertar com o polegar ao lado do carro. */
export function AnswerOption({
  label,
  answer,
  selected,
  onPress,
  testID,
}: {
  label: string;
  answer: CheckAnswer;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const tone =
    answer === 'GOOD'
      ? statusPalette.ok.foreground
      : answer === 'BAD'
        ? statusPalette.attention.foreground
        : colors.textSecondary;
  const icon: IconName =
    answer === 'GOOD' ? 'checkmark-circle' : answer === 'BAD' ? 'alert-circle' : 'remove-circle';
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.option,
        pressed && styles.pressed,
        selected && { borderColor: tone },
      ]}
    >
      <AppText variant="subtitle" style={styles.rowText}>
        {label}
      </AppText>
      <Ionicons
        name={selected ? icon : 'ellipse-outline'}
        size={26}
        color={selected ? tone : colors.border}
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

/** Confirmação obrigatória em forma de caixa de marcar. */
export function ConfirmRow({
  label,
  checked,
  onPress,
  testID,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={styles.confirm}
    >
      <Ionicons
        name={checked ? 'checkbox' : 'square-outline'}
        size={26}
        color={checked ? colors.accent : colors.textSecondary}
        importantForAccessibility="no"
      />
      <AppText style={styles.rowText}>{label}</AppText>
    </Pressable>
  );
}

/** Valor em reais grande, sem caixa. Ao sair do campo, 39900 vira 39.900. */
export function MoneyField({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.money}>
      <AppText variant="label" color={colors.textSecondary}>
        {label}
      </AppText>
      <View style={styles.moneyRow}>
        <AppText variant="subtitle" color={colors.textSecondary}>
          {p.currency}
        </AppText>
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          onBlur={() => {
            const minor = parseBrlMinor(value);
            if (typeof minor === 'number')
              onChange(formatBrlMinor(minor).replace('R$ ', '').replace(/,00$/, ''));
          }}
          keyboardType="decimal-pad"
          maxLength={20}
          placeholder="0"
          placeholderTextColor={colors.textSecondary}
          selectionColor={colors.accent}
          style={[styles.moneyInput, !value && styles.moneyEmpty]}
        />
      </View>
    </View>
  );
}

/** Até onde a régua vai para cada lado; além disso o marcador fica na ponta. */
const SCALE_PERCENT = 30;

/** Posição do marcador na régua, de 0 (30% abaixo) a 1 (30% acima). */
export function scalePosition(percent: number): number {
  return Math.min(1, Math.max(0, 0.5 + percent / (2 * SCALE_PERCENT)));
}

const oneDecimal = (percent: number) => {
  const size = Math.abs(percent);
  return size > 0 && size < 0.1 ? '<0,1%' : `${size.toFixed(1).replace('.', ',')}%`;
};

/** Oferta contra a referência: diferença em destaque e régua com a FIPE no meio. */
export function PriceDifference({
  asking,
  reference,
  testID,
}: {
  asking: number | null;
  reference: number | null;
  testID?: string;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const difference =
    asking !== null && asking > 0 && reference !== null ? comparePrice(asking, reference) : null;
  const tone = !difference
    ? colors.border
    : difference.relative === 'above'
      ? statusPalette.attention.foreground
      : statusPalette.info.foreground;
  const at = `${scalePosition(difference?.differencePercent ?? 0) * 100}%` as const;
  return (
    <View style={styles.difference}>
      {difference ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          testID={testID}
          style={styles.differenceText}
        >
          <AppText variant="display" color={tone}>
            {difference.relative === 'equal'
              ? p.fipeRelative.equal
              : p.priceGap[difference.relative](oneDecimal(difference.differencePercent))}
          </AppText>
          {difference.relative === 'equal' ? null : (
            <AppText color={colors.textSecondary}>
              {p.priceGapValue[difference.relative](
                formatBrlMinor(Math.abs(difference.differenceMinor)),
              )}
            </AppText>
          )}
        </View>
      ) : (
        <AppText color={colors.textSecondary}>{p.priceEmpty}</AppText>
      )}
      <View
        style={styles.scale}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <View style={styles.scaleLine} />
        <View style={styles.scaleCenter} />
        {difference ? <View style={[styles.marker, { left: at, backgroundColor: tone }]} /> : null}
      </View>
      <View style={styles.scaleLabels}>
        <AppText variant="caption" color={colors.textSecondary}>
          {p.priceBelow}
        </AppText>
        <AppText variant="caption" color={colors.text}>
          {p.fipeShort}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {p.priceAbove}
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  list: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  divider: { height: 1, marginLeft: 56, backgroundColor: colors.border },
  row: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  rowText: { flex: 1, gap: 2 },
  value: { flexShrink: 1, textAlign: 'right' },
  pressed: { backgroundColor: colors.surfaceMuted },
  disabled: { opacity: 0.5 },
  track: { flexDirection: 'row', gap: 4 },
  trackSmall: { marginTop: 6 },
  segment: { flex: 1, borderRadius: radius.pill },
  segmentSmall: { flexGrow: 0, flexShrink: 1, flexBasis: 20 },
  option: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md + 4,
    paddingVertical: spacing.sm + 4,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.surface,
  },
  confirm: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 4,
    paddingVertical: spacing.xs,
  },
  money: { paddingHorizontal: spacing.md + 4, paddingTop: spacing.md, paddingBottom: spacing.sm },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  moneyInput: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 0,
    color: colors.text,
    fontFamily: 'Exo2',
    fontSize: 30,
    fontWeight: '600',
  },
  moneyEmpty: { color: colors.textSecondary, fontWeight: '400' },
  difference: { gap: spacing.md, paddingVertical: spacing.sm },
  differenceText: { gap: 2 },
  scale: { height: 24, justifyContent: 'center', marginHorizontal: 9 },
  scaleLine: { height: 4, marginHorizontal: -9, borderRadius: 2, backgroundColor: colors.border },
  scaleCenter: {
    position: 'absolute',
    left: '50%',
    marginLeft: -1,
    width: 2,
    height: 18,
    borderRadius: 1,
    backgroundColor: colors.text,
  },
  marker: {
    position: 'absolute',
    marginLeft: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 3,
    borderColor: colors.background,
  },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -spacing.sm },
}));
