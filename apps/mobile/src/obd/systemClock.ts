import type { Clock } from '@carcheck/obd-core';

/** Relógio real do app (o núcleo é TS puro e não conhece setTimeout). */
export const systemClock: Clock = {
  now: () => Date.now(),
  schedule: (ms, fn) => {
    const handle = setTimeout(fn, ms);
    return () => clearTimeout(handle);
  },
};
