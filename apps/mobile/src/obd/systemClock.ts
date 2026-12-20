import type { Clock } from '@carcheck/obd-core';

import { scheduleTimer } from '@/monitor/timers';

/** Relógio real do app (o núcleo é TS puro e não conhece setTimeout). */
export const systemClock: Clock = {
  now: () => Date.now(),
  schedule: scheduleTimer,
};
