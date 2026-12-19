import { copy } from '@/copy/pt-BR';
import { formatNumber, unitLabel } from '@/design-system/format';
import type { LiveAlert } from '@/obd/liveAlerts';
import { LIVE_UNITS } from '@/obd/sensorLog';

/** Título e texto de um alerta do Ao vivo (fixo ou limite do usuário). */
export function alertTitle(a: LiveAlert): string {
  if (a.kind === 'ABOVE' || a.kind === 'BELOW') {
    const unit = LIVE_UNITS[a.sensor];
    const fmt = (v: number) => `${formatNumber(v, unit)} ${unitLabel(unit)}`.trim();
    const make = a.kind === 'ABOVE' ? copy.liveAlerts.custom.above : copy.liveAlerts.custom.below;
    return make(copy.live.tiles[a.sensor], fmt(a.value), fmt(a.limit));
  }
  return copy.liveAlerts[a.kind].title(a.value);
}

export function alertBody(a: LiveAlert): string {
  return a.kind === 'ABOVE' || a.kind === 'BELOW'
    ? copy.liveAlerts.custom.body
    : copy.liveAlerts[a.kind].body;
}
