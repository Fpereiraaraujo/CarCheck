import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card, Screen, StatusBadge } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { radius, spacing, touch } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import type { HistoryEntry } from '@/history/HistoryStore';
import { useHistory } from '@/history/HistoryProvider';

import { assessmentBadges } from '../result/assessmentView';

export function confirmDestructive(title: string, body: string, onConfirm: () => void) {
  Alert.alert(title, body, [
    { text: copy.history.cancel, style: 'cancel' },
    { text: copy.history.confirm, style: 'destructive', onPress: onConfirm },
  ]);
}

function HistoryItem({ entry, onPress }: { entry: HistoryEntry; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { result } = entry;
  const when = formatDateTime(result.finishedAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy.history.open(when)}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
      testID={`history-${entry.id}`}
    >
      <View style={styles.itemBody}>
        <AppText variant="bodyStrong">{when}</AppText>
        <View style={styles.badges}>
          {result.origin !== 'REAL' ? (
            <StatusBadge tone="simulated" label={copy.history.simulated} />
          ) : null}
          {assessmentBadges(result.assessment).map((b) => (
            <StatusBadge key={b.label} tone={b.tone} label={b.label} />
          ))}
        </View>
        <AppText color={colors.textSecondary}>
          {result.dtcs.length > 0
            ? `${copy.history.codes(result.dtcs.length)}: ${result.dtcs.map((d) => d.code).join(', ')}`
            : copy.history.noCodes}
        </AppText>
      </View>
      <Ionicons
        name="chevron-forward"
        size={22}
        color={colors.textSecondary}
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

export function HistoryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { entries, loaded, clear } = useHistory();
  return (
    <Screen title={copy.history.title} inTabs testID="history-screen">
      <AppText color={colors.textSecondary}>{copy.history.intro}</AppText>
      {!loaded ? (
        <AppText color={colors.textSecondary}>{copy.history.loading}</AppText>
      ) : entries.length === 0 ? (
        <Card>
          <AppText color={colors.textSecondary}>{copy.history.empty}</AppText>
        </Card>
      ) : (
        <>
          {entries.map((entry) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              onPress={() => router.push({ pathname: '/historico/[id]', params: { id: entry.id } })}
            />
          ))}
          <Button
            label={copy.history.clear}
            variant="ghost"
            onPress={() =>
              confirmDestructive(copy.history.clearTitle, copy.history.clearBody, () => {
                void clear();
              })
            }
          />
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, shadows }) => ({
  item: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  itemBody: { flex: 1, gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
