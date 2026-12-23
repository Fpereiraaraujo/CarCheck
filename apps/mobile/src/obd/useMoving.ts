import { useEffect, useState } from 'react';

import { nowMs } from '@/design-system/format';

import { liveMotion } from './motion';
import { useObd } from './ObdProvider';

/** Ao sair do Ao vivo andando, o carro ainda conta como andando por este tempo. */
export const MOVING_MEMORY_MS = 2 * 60_000;

/** O carro está andando agora, ou estava há pouco, quando o Ao vivo foi fechado. */
export function useMoving(): boolean {
  const { live } = useObd().state;
  const movingAt = live.status === 'IDLE' ? live.movingAt : undefined;
  const [expired, setExpired] = useState<number | null>(null);
  useEffect(() => {
    if (movingAt === undefined) return undefined;
    const left = Math.max(0, movingAt + MOVING_MEMORY_MS - nowMs());
    const t = setTimeout(() => setExpired(movingAt), left);
    return () => clearTimeout(t);
  }, [movingAt]);
  return liveMotion(live) === 'MOVING' || (movingAt !== undefined && expired !== movingAt);
}
