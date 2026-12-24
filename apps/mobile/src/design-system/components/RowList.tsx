import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { keepTogether } from '../format';
import { makeStyles, useTheme } from '../theme';
import { radius, spacing, type IconName } from '../tokens';
import { AppText } from './AppText';

/** Várias linhas num cartão só, separadas por um fio (em vez de um cartão por linha). */
export function RowList({
  children,
  inset = 56,
  testID,
}: {
  children: ReactNode;
  /** Recuo do fio: 56 alinha com o texto depois do ícone; 16 para linhas sem ícone. */
  inset?: number;
  testID?: string;
}) {
  const styles = useStyles();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.list} testID={testID}>
      {rows.map((row, i) => (
        <Fragment key={row.key ?? i}>
          {i > 0 ? <View style={[styles.divider, { marginLeft: inset }]} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export interface ListRowProps {
  icon: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string | undefined;
  subtitleColor?: string | undefined;
  subtitleTestID?: string;
  value?: string | undefined;
  /** Valor em destaque (dinheiro, distância); sem isto, sai discreto. */
  strongValue?: boolean;
  /** Sinal à direita; null tira. */
  trailing?: IconName | null;
  /** Conteúdo extra embaixo do texto (barra, traços). */
  below?: ReactNode;
  /** Botão próprio à direita (ex.: remover), fora da área de toque da linha. */
  action?: ReactNode;
  disabled?: boolean;
  selected?: boolean;
  /** Sem onPress, a linha só informa. */
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}

/** Linha de lista: ícone de linha, título, apoio, valor e um sinal à direita. */
export function ListRow({
  icon,
  iconColor,
  title,
  subtitle,
  subtitleColor,
  subtitleTestID,
  value,
  strongValue = false,
  trailing = 'chevron-forward',
  below,
  action,
  disabled = false,
  selected,
  onPress,
  accessibilityLabel,
  testID,
}: ListRowProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const label = accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join('. ');
  const content = (
    <>
      <Ionicons
        name={icon}
        size={24}
        color={iconColor ?? colors.textSecondary}
        importantForAccessibility="no"
      />
      <View style={styles.text}>
        <View style={styles.head}>
          <AppText variant="bodyStrong" style={styles.title}>
            {title}
          </AppText>
          {value ? (
            <AppText
              variant={strongValue ? 'bodyStrong' : 'label'}
              color={strongValue ? colors.text : colors.textSecondary}
              style={styles.value}
            >
              {value}
            </AppText>
          ) : null}
        </View>
        {subtitle ? (
          <AppText
            variant="caption"
            color={subtitleColor ?? colors.textSecondary}
            testID={subtitleTestID}
          >
            {keepTogether(subtitle)}
          </AppText>
        ) : null}
        {below}
      </View>
      {onPress && trailing ? (
        <Ionicons
          name={trailing}
          size={18}
          color={selected ? colors.accent : colors.textSecondary}
          importantForAccessibility="no"
        />
      ) : null}
    </>
  );
  if (!onPress)
    return (
      <View style={styles.row} testID={testID}>
        <View accessible accessibilityLabel={label} style={styles.info}>
          {content}
        </View>
        {action}
      </View>
    );
  const row = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        action ? styles.withAction : null,
        pressed && styles.pressed,
        disabled && !selected && styles.disabled,
      ]}
    >
      {content}
    </Pressable>
  );
  if (!action) return row;
  return (
    <View style={styles.split}>
      {row}
      {action}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  list: { borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: colors.border },
  row: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  split: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.md },
  withAction: { flex: 1 },
  info: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: 2 },
  /** Título e valor na mesma linha; sem espaço (letra grande), o valor desce inteiro. */
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
  title: { maxWidth: '100%' },
  value: { marginLeft: 'auto', textAlign: 'right' },
  pressed: { backgroundColor: colors.surfaceMuted },
  disabled: { opacity: 0.5 },
}));
