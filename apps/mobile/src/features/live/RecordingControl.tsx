import type { DataOrigin } from '@carcheck/obd-core';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Button } from '@/design-system/components';
import { nowMs } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { radius, spacing } from '@/design-system/tokens';
import { startRecording, stopRecording, useRecordingState } from '@/obd/liveRecording';
import { useVehicle, vehicleName } from '@/vehicle/vehicle';

const mmss = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** Controle "Gravar sessão" do Ao vivo: começa só quando a pessoa toca; mostra o tempo gravado. */
export function RecordingControl({
  origin,
  canStart,
}: {
  origin: DataOrigin;
  /** Scanner conectado (sem conexão não há o que gravar). */
  canStart: boolean;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const vehicle = useVehicle();
  const { active, lastSaved } = useRecordingState();
  const [now, setNow] = useState(0);
  const [nothing, setNothing] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(nowMs()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  if (active) {
    return (
      <View style={[styles.box, { borderColor: statusPalette.serious.foreground }]}>
        <View style={styles.row}>
          <View style={[styles.dot, { backgroundColor: statusPalette.serious.foreground }]} />
          <AppText
            variant="bodyStrong"
            style={styles.flex}
            accessibilityLiveRegion="polite"
            testID="recording-active"
          >
            {copy.recording.recording(mmss(now >= active.startedAt ? now - active.startedAt : 0))}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {copy.recording.readings(active.samples)}
          </AppText>
        </View>
        <Button
          label={copy.recording.stop}
          variant="secondary"
          icon="stop-circle-outline"
          onPress={() => setNothing(stopRecording('USER', nowMs()) === null)}
          testID="recording-stop"
        />
      </View>
    );
  }

  if (!canStart && !lastSaved) return null;
  return (
    <View style={styles.box}>
      {canStart ? (
        <Button
          label={copy.recording.start}
          variant="secondary"
          icon="recording-outline"
          onPress={() => {
            setNothing(false);
            startRecording({
              origin,
              carId: vehicle?.id ?? null,
              carName: vehicle ? vehicleName(vehicle) : null,
              now: nowMs(),
            });
          }}
          testID="recording-start"
        />
      ) : null}
      {nothing ? (
        <AppText variant="caption" color={colors.textSecondary} testID="recording-nothing">
          {copy.recording.nothing}
        </AppText>
      ) : lastSaved ? (
        <View style={styles.row}>
          <AppText variant="caption" color={colors.textSecondary} style={styles.flex}>
            {copy.recording.saved}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/sessoes/[id]', params: { id: lastSaved } })}
            hitSlop={8}
            testID="recording-open"
          >
            <AppText variant="caption" color={colors.accent}>
              {copy.recording.open}
            </AppText>
          </Pressable>
        </View>
      ) : (
        <AppText variant="caption" color={colors.textSecondary}>
          {copy.recording.hint}
        </AppText>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  box: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1 },
}));
