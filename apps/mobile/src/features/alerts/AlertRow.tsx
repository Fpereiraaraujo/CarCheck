import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import type { Alert } from '@/alerts/types';
import { copy } from '@/copy/pt-BR';
import { AppText, StatusPill } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch } from '@/design-system/tokens';

import { alertIcon, alertTone, alertValue, SEVERITY_TONE } from './alertVisual';

const a = copy.alerts;

interface AlertItemProps {
  alert: Alert;
  carName: string | null;
  /** Hora ou data, conforme o grupo em que o alerta aparece. */
  when: string;
  onPress: () => void;
}

function itemLabel(alert: Alert, carName: string | null, when: string): string {
  return [
    alert.readAt === undefined ? a.unreadDot : null,
    a.severity[alert.severity],
    alert.title,
    alert.body,
    alert.status !== 'active' ? a.status[alert.status] : null,
    carName,
    alert.origin !== 'REAL' ? a.simulated : null,
    when,
  ]
    .filter(Boolean)
    .join('. ');
}

/** O alerta aberto mais sério: cartão grande, na cor da gravidade, com o número lido. */
export function AlertHighlight({ alert, carName, when, onPress }: AlertItemProps) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const tone = SEVERITY_TONE[alert.severity];
  const palette = statusPalette[tone];
  const reading = alertValue(alert);
  const meta = [carName, alert.origin !== 'REAL' ? a.simulated : null, when].filter(Boolean);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={itemLabel(alert, carName, when)}
      testID={`alert-row-${alert.id}`}
      style={({ pressed }) => [
        styles.highlight,
        { backgroundColor: palette.background, borderColor: `${palette.foreground}66` },
        pressed && styles.pressedOpacity,
      ]}
    >
      <View style={styles.highlightHead}>
        <View style={[styles.bigIcon, { backgroundColor: palette.foreground }]}>
          <Ionicons name={alertIcon(alert)} size={26} color={palette.background} />
          {alert.readAt === undefined ? (
            <View
              style={[styles.dot, { borderColor: palette.background }]}
              testID="alert-unread-dot"
            />
          ) : null}
        </View>
        <View style={styles.text}>
          <AppText variant="label" color={palette.foreground}>
            {a.severity[alert.severity]}
          </AppText>
          <AppText variant="subtitle">{alert.title}</AppText>
        </View>
      </View>
      {reading ? (
        <AppText variant="hero">
          {reading.value}
          <AppText variant="subtitle" color={colors.textSecondary}>{` ${reading.unit}`}</AppText>
        </AppText>
      ) : null}
      <AppText>{alert.body}</AppText>
      <View style={styles.highlightFoot}>
        <AppText variant="caption" color={colors.textSecondary} style={styles.flex}>
          {meta.join(' · ')}
        </AppText>
        <AppText variant="bodyStrong" color={palette.foreground}>
          {a.detail.open}
        </AppText>
        <Ionicons name="chevron-forward" size={18} color={palette.foreground} />
      </View>
    </Pressable>
  );
}

/** Uma notificação da lista: ícone na cor da gravidade, título, texto, número lido e hora. */
export function AlertRow({ alert, carName, when, onPress }: AlertItemProps) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const closed = alert.status !== 'active';
  const palette = statusPalette[alertTone(alert)];
  const unread = alert.readAt === undefined;
  const reading = alertValue(alert);
  const meta = [carName, alert.origin !== 'REAL' ? a.simulated : null].filter(Boolean);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={itemLabel(alert, carName, when)}
      testID={`alert-row-${alert.id}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: palette.background }]}>
        <Ionicons name={alertIcon(alert)} size={22} color={palette.foreground} />
        {unread ? <View style={styles.dot} testID="alert-unread-dot" /> : null}
      </View>
      <View style={styles.text}>
        <AppText
          variant="bodyStrong"
          color={closed ? colors.textSecondary : colors.text}
          numberOfLines={2}
        >
          {alert.title}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
          {alert.body}
        </AppText>
        {meta.length ? (
          <AppText variant="label" color={colors.textSecondary}>
            {meta.join(' · ')}
          </AppText>
        ) : null}
        {closed ? (
          <View style={styles.status}>
            <StatusPill tone="neutral" label={a.status[alert.status]} />
          </View>
        ) : null}
      </View>
      <View style={styles.side}>
        <AppText variant="caption" color={colors.textSecondary}>
          {when}
        </AppText>
        {reading ? (
          <AppText variant="subtitle" color={palette.foreground}>
            {reading.value}
            <AppText variant="caption" color={palette.foreground}>{` ${reading.unit}`}</AppText>
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  highlight: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  highlightHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  highlightFoot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  bigIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedOpacity: { opacity: 0.85 },
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    minHeight: touch.minSize,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  side: { alignItems: 'flex-end', gap: 2 },
  status: { marginTop: spacing.xs },
  /** Recortado do ícone pela borda da cor do cartão. */
  dot: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.primary,
  },
}));
