import type { AlertCategory, AlertSeverity } from '@/alerts/types';
import type { IconName, StatusTone } from '@/design-system/tokens';

/** Ícone por tipo de alerta (Ionicons, sem emoji). A cor vem da gravidade. */
export const CATEGORY_ICON: Record<AlertCategory, IconName> = {
  diagnostic: 'construct-outline',
  fuel: 'speedometer-outline',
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
