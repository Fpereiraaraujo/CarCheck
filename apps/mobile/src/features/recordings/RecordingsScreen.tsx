import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Card, Screen, StatusBadge } from '@/design-system/components';
import { formatDateTime } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing, touch } from '@/design-system/tokens';
import { useRecordings, type LiveRecording } from '@/obd/liveRecording';

import { useGoBack } from '../shared/navigation';

export function recordingDuration(rec: LiveRecording): string {
  const total = Math.max(0, Math.round((rec.endedAt - rec.startedAt) / 1000));
  return copy.recording.minutes(Math.floor(total / 60), total % 60);
}

/** Lista das sessões gravadas no Ao vivo (Garagem > Sessões gravadas). */
export function RecordingsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack();
  const router = useRouter();
  const recordings = useRecordings();
  return (
    <Screen title={copy.recording.title} onBack={goBack} testID="recordings-screen">
      <AppText color={colors.textSecondary}>{copy.recording.hint}</AppText>
      {recordings.length === 0 ? (
        <Card>
          <AppText color={colors.textSecondary}>{copy.recording.empty}</AppText>
        </Card>
      ) : (
        recordings.map((rec) => {
          const when = formatDateTime(rec.startedAt);
          return (
            <Pressable
              key={rec.id}
              accessibilityRole="button"
              accessibilityLabel={copy.recording.openItem(when)}
              onPress={() => router.push({ pathname: '/sessoes/[id]', params: { id: rec.id } })}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              testID={`recording-${rec.id}`}
            >
              <View style={styles.body}>
                <AppText variant="bodyStrong">{when}</AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {[rec.carName, recordingDuration(rec)].filter(Boolean).join(' · ')}
                </AppText>
                {rec.origin !== 'REAL' ? (
                  <View style={styles.badges}>
                    <StatusBadge tone="simulated" label={copy.recording.simulated} />
                  </View>
                ) : null}
              </View>
              <Ionicons
                name="chevron-forward"
                size={22}
                color={colors.textSecondary}
                importantForAccessibility="no"
              />
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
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
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  body: { flex: 1, gap: spacing.xs },
  badges: { flexDirection: 'row', gap: spacing.sm },
}));
