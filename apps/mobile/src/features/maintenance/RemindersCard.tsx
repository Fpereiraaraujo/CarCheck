import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { notificationPermission, openNotificationSettings } from '@/alerts/nativeNotifications';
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

  // Ligado no app mas sem permissão (tirada no Android ou cópia restaurada em outro celular):
  // nenhum aviso chegaria, e o cartão dizia "ligados".
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const check = () =>
      void notificationPermission().then((p) => {
        if (alive) setBlocked(p === 'DENIED' || p === 'UNDETERMINED');
      });
    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [on]);

  const allow = async () => {
    setBusy(true);
    const outcome = await enableReminders(getGarage(), getMaintenance(), nowMs());
    setBusy(false);
    if (outcome === 'ENABLED') setBlocked(false);
    else openNotificationSettings();
  };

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
      {on && !blocked ? <AppText variant="bodyStrong">{m.remindersOn}</AppText> : null}
      {on && blocked ? (
        <>
          <AppText accessibilityRole="alert" testID="maintenance-reminders-blocked">
            {m.remindersBlocked}
          </AppText>
          <Button
            label={m.remindersAllow}
            icon="notifications-outline"
            disabled={busy}
            onPress={() => void allow()}
            testID="maintenance-reminders-allow"
          />
        </>
      ) : null}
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
