import { FREEZE_FRAME_PIDS, type FreezeFramePid } from '@carcheck/obd-core';
import { View } from 'react-native';

import { copy } from '@/copy/pt-BR';
import { AppText } from '@/design-system/components';
import { formatNumber, unitLabel } from '@/design-system/format';
import { makeStyles, useTheme } from '@/design-system/theme';
import { spacing } from '@/design-system/tokens';
import { LIVE_UNITS } from '@/obd/sensorLog';

const f = copy.centralTests.freeze;

export function freezeRows(values: Partial<Record<FreezeFramePid, number>>) {
  return FREEZE_FRAME_PIDS.flatMap((pid) => {
    const value = values[pid];
    if (value === undefined) return [];
    const unit = LIVE_UNITS[pid];
    const text = `${formatNumber(value, unit)} ${unitLabel(unit)}`.trim();
    return [{ pid, label: copy.live.tiles[pid], text }];
  });
}

/** Foto da falha: só o que a central mandou; o que ela não guardou fica de fora, nunca zero. */
export function FreezeFrameValues({
  dtc,
  values,
}: {
  dtc: string;
  values: Partial<Record<FreezeFramePid, number>>;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const rows = freezeRows(values);
  return (
    <View style={styles.list} testID="freeze-done">
      <AppText variant="bodyStrong">{f.dtc(dtc)}</AppText>
      {rows.length === 0 ? <AppText>{f.empty}</AppText> : null}
      {rows.map(({ pid, label, text }) => {
        return (
          <View
            key={pid}
            style={styles.row}
            accessible
            accessibilityLabel={`${label}: ${text}`}
            testID={`freeze-${pid}`}
          >
            <AppText style={styles.flex}>{label}</AppText>
            <AppText variant="bodyStrong">{text}</AppText>
          </View>
        );
      })}
      <AppText variant="caption" color={colors.textSecondary}>
        {f.missing}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
}));
