import { useState } from 'react';

import { copy } from '@/copy/pt-BR';
import { AppText, Button, Card } from '@/design-system/components';
import { nowMs } from '@/design-system/format';
import { useTheme } from '@/design-system/theme';
import { getMaintenance } from '@/maintenance/maintenance';
import {
  disableReminders,
  enableReminders,
  remindersEnabled,
  type EnableOutcome,
} from '@/maintenance/reminders';
import { getGarage } from '@/vehicle/vehicle';

const m = copy.maintenance;

const NOTICE: Record<Exclude<EnableOutcome, 'ENABLED'>, string> = {
  DENIED: m.remindersDenied,
  UNAVAILABLE: m.remindersUnavailable,
};

/** Liga/desliga os avisos. A permissão só é pedida quando a pessoa liga. */
export function RemindersCard({ body }: { body: string }) {
  const { colors } = useTheme();
  const [on, setOn] = useState(remindersEnabled);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const toggle = async () => {
    setBusy(true);
    setNotice(null);
    if (on) {
      await disableReminders(getGarage(), getMaintenance(), nowMs());
      setOn(false);
    } else {
      const outcome = await enableReminders(getGarage(), getMaintenance(), nowMs());
      if (outcome === 'ENABLED') setOn(true);
      else setNotice(NOTICE[outcome]);
    }
    setBusy(false);
  };

  return (
    <Card testID="maintenance-reminders">
      <AppText variant="subtitle" accessibilityRole="header">
        {m.remindersTitle}
      </AppText>
      <AppText color={colors.textSecondary}>{body}</AppText>
      {on ? <AppText variant="bodyStrong">{m.remindersOn}</AppText> : null}
      {notice ? (
        <AppText accessibilityRole="alert" testID="maintenance-reminders-notice">
          {notice}
        </AppText>
      ) : null}
      <Button
        label={on ? m.remindersTurnOff : m.remindersOff}
        variant={on ? 'ghost' : 'secondary'}
        icon={on ? 'notifications-off-outline' : 'notifications-outline'}
        disabled={busy}
        onPress={() => void toggle()}
        testID="maintenance-reminders-toggle"
      />
    </Card>
  );
}
