import type { Alert, AlertCategory, AlertSeverity } from '@/alerts/types';
import { formatNumber, unitLabel } from '@/design-system/format';
import type { IconName, StatusTone } from '@/design-system/tokens';

/** Ícone por tipo de alerta (Ionicons, sem emoji). A cor vem da gravidade. */
export const CATEGORY_ICON: Record<AlertCategory, IconName> = {
  diagnostic: 'warning-outline',
  fuel: 'water-outline',
  temperature: 'thermometer-outline',
  electrical: 'flash-outline',
  sensor: 'options-outline',
  maintenance: 'build-outline',
  connection: 'bluetooth-outline',
  trip: 'map-outline',
  service: 'megaphone-outline',
};

/** Gravidade → tom do design system (ícone + texto + cor, nunca só cor). */
export const SEVERITY_TONE: Record<AlertSeverity, StatusTone> = {
  critical: 'serious',
  warning: 'attention',
  info: 'info',
  success: 'ok',
};

/** Ícone do alerta: a verificação concluída não é uma falha, então não leva o triângulo. */
export function alertIcon(alert: Pick<Alert, 'category' | 'ruleId'>): IconName {
  return alert.ruleId === 'diagnostic.done' ? 'scan-outline' : CATEGORY_ICON[alert.category];
}

/** Encerrado perde a cor: na lista, só o que continua aberto chama atenção. */
export function alertTone(alert: Pick<Alert, 'severity' | 'status'>): StatusTone {
  return alert.status === 'active' ? SEVERITY_TONE[alert.severity] : 'neutral';
}

/** Número lido, para destacar. O km de manutenção fica no texto, que diz se falta ou passou. */
export function alertValue(
  alert: Pick<Alert, 'value' | 'unit'>,
): { value: string; unit: string } | null {
  if (alert.value === undefined || !alert.unit || alert.unit === 'km') return null;
  return { value: formatNumber(alert.value, alert.unit), unit: unitLabel(alert.unit) };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Grupo de data da lista: "Hoje", "Ontem" ou "dd/mm/aaaa". */
export function dayGroup(at: number, now: number, today: string, yesterday: string): string {
  const day = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const diff = Math.round((day(now) - day(at)) / 86_400_000);
  if (diff === 0) return today;
  if (diff === 1) return yesterday;
  const d = new Date(at);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function clock(at: number): string {
  const d = new Date(at);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
