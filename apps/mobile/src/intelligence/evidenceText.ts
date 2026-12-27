import type { Unit } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';
import { formatNumber, unitLabel } from '@/design-system/format';

import type { Evidence } from './context';

const UNITS: readonly Unit[] = [
  'rpm',
  'km/h',
  'celsius',
  'volt',
  'percent',
  'km',
  'minutes',
  'kpa',
  'g/s',
  'degree',
  'none',
];
const isUnit = (u: string): u is Unit => (UNITS as readonly string[]).includes(u);

/**
 * Valor de um dado para a pessoa ler ("13,8 V", "92 °C", "Acesa", "Confirmada"). O contexto
 * guarda o valor cru, com a unidade interna, porque é o que vai para a análise.
 */
export function evidenceText(e: Evidence): string {
  if (e.value === null) return copy.common.unavailable;
  if (typeof e.value === 'boolean') return e.value ? copy.result.milOn : copy.result.milOff;
  if (typeof e.value === 'number') {
    if (e.unit && isUnit(e.unit))
      return `${formatNumber(e.value, e.unit)} ${unitLabel(e.unit)}`.trim();
    return `${e.value.toFixed(1).replace('.', ',')} ${e.unit ?? ''}`.trim();
  }
  if (e.id.startsWith('dtc:')) {
    const states: Record<string, { label: string }> = copy.dtcStates;
    return e.value
      .split(', ')
      .map((s) => states[s]?.label ?? s)
      .join(', ');
  }
  return e.value;
}
