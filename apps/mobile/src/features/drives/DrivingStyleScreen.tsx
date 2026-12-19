import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { AppText, Card, Screen } from '@/design-system/components';
import { nowMs } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import { sumStyles } from '@/drives/analysis';
import { useDriveState } from '@/drives/driveRecorder';
import { useDrives } from '@/drives/driveStore';
import { useVehicle } from '@/vehicle/vehicle';

import { useGoBack } from '../shared/navigation';
import { StyleBreakdown } from './StyleBreakdown';

const s = copy.drivingStyle;
export const STYLE_WINDOW_MS = 30 * 24 * 3_600_000;

/** Estilo de direção dos últimos 30 dias (todas as viagens do diário do carro em uso). */
export function DrivingStyleScreen() {
  const { colors } = useTheme();
  const goBack = useGoBack();
  const car = useVehicle();
  const [now] = useState(nowMs);
  const recording = useDriveState().status === 'RECORDING';
  const drives = useDrives(car?.id ?? null).filter((x) => x.startedAt >= now - STYLE_WINDOW_MS);
  const km = drives.reduce((acc, x) => acc + x.km, 0);
  const idle = drives.some((x) => x.idleLiters !== null)
    ? drives.reduce((acc, x) => acc + (x.idleLiters ?? 0), 0)
    : null;
  return (
    <Screen title={s.title} onBack={goBack} testID="driving-style">
      <AppText color={colors.textSecondary}>{s.intro}</AppText>
      <Card>
        <AppText variant="subtitle" accessibilityRole="header">
          {s.period}
        </AppText>
        {recording ? (
          <AppText>{copy.drives.hiddenWhileDriving}</AppText>
        ) : drives.length === 0 ? (
          <AppText color={colors.textSecondary} testID="style-empty">
            {s.empty}
          </AppText>
        ) : (
          <>
            <AppText color={colors.textSecondary}>
              {s.trips(drives.length, copy.drives.km(km))}
            </AppText>
            <StyleBreakdown
              style={sumStyles(drives.map((x) => x.style))}
              km={km}
              idleLiters={idle}
            />
          </>
        )}
      </Card>
      <AppText variant="caption" color={colors.textSecondary}>
        {s.how}
      </AppText>
    </Screen>
  );
}
