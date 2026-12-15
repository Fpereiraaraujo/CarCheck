import type { DiagnosticResult } from '@carcheck/obd-core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText, Card, Gauge } from '@/design-system/components';
import { radius, spacing } from '@/design-system/tokens';
import { makeStyles, useTheme } from '@/design-system/theme';

import { readinessView } from './readinessView';

/** Autotestes da central (monitores de prontidão do PID 01). Some em verificações antigas. */
export function ReadinessCard({
  readiness,
}: {
  readiness: DiagnosticResult['readiness'] | undefined;
}) {
  const { colors, statusPalette } = useTheme();
  const styles = useStyles();
  if (!readiness || readiness.status === 'NOT_REQUESTED') return null;
  const view = readinessView(readiness);
  return (
    <Card testID="readiness">
      <AppText variant="subtitle" accessibilityRole="header">
        {copy.readiness.title}
      </AppText>
      <AppText color={colors.textSecondary}>{copy.readiness.intro}</AppText>
      {view === null ? (
        <AppText>{copy.readiness.unavailable}</AppText>
      ) : view.total === 0 ? (
        <AppText>{copy.readiness.noneSupported}</AppText>
      ) : (
        <>
          <View style={styles.summary}>
            <Gauge
              fraction={view.done / view.total}
              sweep={360}
              size={84}
              stroke={9}
              color={view.incomplete === 0 ? colors.accent : statusPalette.info.foreground}
              testID="readiness-ring"
            >
              <AppText variant="subtitle" importantForAccessibility="no">
                {`${view.done}/${view.total}`}
              </AppText>
            </Gauge>
            <AppText variant="bodyStrong" style={styles.flex}>
              {copy.readiness.summary(view.done, view.total)}
            </AppText>
          </View>
          {view.recentlyClearedHint ? (
            <View style={styles.hint} testID="readiness-recently-cleared">
              <Ionicons
                name={statusPalette.info.icon}
                size={20}
                color={statusPalette.info.foreground}
                importantForAccessibility="no"
              />
              <AppText style={styles.flex}>{copy.readiness.recentlyCleared}</AppText>
            </View>
          ) : null}
          {view.monitors.map((m) => {
            const name = copy.readiness.monitors[m.id];
            const status = m.complete ? copy.readiness.complete : copy.readiness.incomplete;
            return (
              <View
                key={m.id}
                style={styles.row}
                accessible
                accessibilityLabel={`${name}: ${status}`}
                testID={`monitor-${m.id}`}
              >
                <Ionicons
                  name={m.complete ? 'checkmark-circle' : 'time-outline'}
                  size={20}
                  color={m.complete ? colors.textSecondary : statusPalette.info.foreground}
                  importantForAccessibility="no"
                />
                <AppText style={styles.flex}>{name}</AppText>
                <AppText variant="bodyStrong">{status}</AppText>
              </View>
            );
          })}
          {view.incomplete > 0 ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {copy.readiness.incompleteNote}
            </AppText>
          ) : null}
        </>
      )}
    </Card>
  );
}

const useStyles = makeStyles(({ statusPalette }) => ({
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  hint: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: statusPalette.info.background,
  },
}));
