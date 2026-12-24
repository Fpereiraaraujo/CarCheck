import { useEffect } from 'react';

import { nowMs } from '@/design-system/format';

import { refreshRemindersOnLaunch } from './reminders';

/** Ao abrir o app, recoloca os avisos de manutenção que se perderam. */
export function ReminderSync() {
  useEffect(() => refreshRemindersOnLaunch(nowMs()), []);
  return null;
}
