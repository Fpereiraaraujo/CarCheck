import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, BulletList, RowList } from '@/design-system/components';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { rateStyle, type DriveStyle } from '@/drives/analysis';

const s = copy.drivingStyle;
const TONE = { SMOOTH: 'ok', MODERATE: 'attention', AGITATED: 'serious' } as const;
const ICON = {
  SMOOTH: 'checkmark-circle-outline',
  MODERATE: 'alert-circle-outline',
  AGITATED: 'warning-outline',
} as const;

/** Classificação em palavras, contagens e dicas. Sem nota numérica. */
export function StyleBreakdown({
  style,
  km,
  idleLiters,
}: {
  style: DriveStyle;
  km: number;
  idleLiters: number | null;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const { rating, tips } = rateStyle(style, km);
  const tone = statusPalette[TONE[rating]].foreground;
  const rows: [string, string][] = [
    [s.hardBrakes, String(style.hardBrakes)],
    [s.hardAccels, String(style.hardAccels)],
    [s.highRpm, s.minutes(style.highRpmMs)],
    [s.longIdles, String(style.longIdles)],
    [s.idleTime, s.minutes(style.idleMs)],
  ];
  return (
    <View style={styles.wrap} testID="style-breakdown">
      <View style={styles.rating}>
        <Ionicons name={ICON[rating]} size={26} color={tone} importantForAccessibility="no" />
        <AppText style={styles.ratingText} color={tone}>
          {s.ratings[rating]}
        </AppText>
      </View>
      <AppText testID="style-rating-body">{s.ratingBody[rating]}</AppText>
      <RowList inset={16}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
            <AppText style={styles.flex}>{label}</AppText>
            <AppText variant="bodyStrong">{value}</AppText>
          </View>
        ))}
      </RowList>
      {idleLiters !== null && idleLiters >= 0.05 ? (
        <AppText color={colors.textSecondary}>
          {s.idleFuel(idleLiters.toFixed(1).replace('.', ','))}
        </AppText>
      ) : null}
      <AppText variant="subtitle" accessibilityRole="header">
        {s.tipsTitle}
      </AppText>
      {tips.length ? (
        <BulletList items={tips.map((t) => s.tips[t])} />
      ) : (
        <AppText color={colors.textSecondary}>{s.noTips}</AppText>
      )}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { gap: spacing.md },
  rating: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ratingText: { flex: 1, fontSize: 24, lineHeight: 30, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
  flex: { flex: 1 },
}));
