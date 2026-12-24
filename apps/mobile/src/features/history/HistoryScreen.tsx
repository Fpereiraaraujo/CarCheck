import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { isCleanCheck } from '@/obd/cleanCheck';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  MoreInfo,
  Screen,
  StatusBadge,
} from '@/design-system/components';
import { useConfirmDestructive } from '@/design-system/confirm';
import { formatDateTime } from '@/design-system/format';
import { radius, spacing, touch } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';
import type { HistoryEntry } from '@/history/HistoryStore';
import { useCheckCars } from '@/history/checkCars';
import { useHistory } from '@/history/HistoryProvider';
import { useGarage, vehicleName } from '@/vehicle/vehicle';

import { assessmentBadges } from '../result/assessmentView';
import { useGoBack } from '../shared/navigation';

function HistoryItem({
  entry,
  carName,
  onPress,
}: {
  entry: HistoryEntry;
  carName: string | null;
  onPress: () => void;
}) {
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
        {carName ? (
          <AppText variant="caption" color={colors.accent} testID="history-car">
            {carName}
          </AppText>
        ) : null}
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
            : isCleanCheck(result)
              ? copy.history.noCodes
              : copy.history.codesUnread}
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
  const confirmDestructive = useConfirmDestructive();
  const { colors } = useTheme();
  const goBack = useGoBack();
  const router = useRouter();
  const { entries: allEntries, loaded, failed, removeMany, retry } = useHistory();
  const entries = allEntries.filter((entry) => entry.result.context?.purchaseRequestAt == null);
  const checkCars = useCheckCars();
  const garage = useGarage();
  // Todas as verificações, de todos os carros, com o nome do carro quando ele é conhecido.
  const carName = (id: string) => {
    const car = garage.cars.find((c) => c.id === checkCars[id]);
    return car ? vehicleName(car) : null;
  };
  return (
    <Screen title={copy.history.title} onBack={goBack} testID="history-screen">
      <MoreInfo text={copy.history.intro} />
      {failed ? (
        <Card testID="history-failed">
          <AppText>{copy.history.failed}</AppText>
          <Button label={copy.history.retry} variant="secondary" onPress={() => void retry()} />
        </Card>
      ) : null}
      {!loaded ? (
        <AppText color={colors.textSecondary}>{copy.history.loading}</AppText>
      ) : entries.length === 0 && failed ? null : entries.length === 0 ? (
        <EmptyState icon="time-outline" title={copy.history.empty}>
          <Button label={copy.home.checkCar} onPress={() => router.push('/conexao')} />
        </EmptyState>
      ) : (
        <>
          {entries.map((entry) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              carName={garage.cars.length > 1 ? carName(entry.id) : null}
              onPress={() => router.push({ pathname: '/historico/[id]', params: { id: entry.id } })}
            />
          ))}
          <Button
            label={copy.history.clear}
            variant="ghost"
            onPress={() =>
              confirmDestructive(copy.history.clearTitle, copy.history.clearBody, () => {
                void removeMany(entries.map((entry) => entry.id));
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
