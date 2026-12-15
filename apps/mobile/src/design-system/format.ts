import type { Reading, Unit } from '@carcheck/obd-core';

import { copy } from '@/copy/pt-BR';

const unitSuffix: Record<Unit, string> = {
  rpm: ' rpm',
  celsius: ' °C',
  'km/h': ' km/h',
  volt: ' V',
  percent: '%',
  km: ' km',
  minutes: ' min',
  none: '',
};

/** Unidade sozinha, para mostrar abaixo do número (ex.: "rpm", "°C"). */
export function unitLabel(unit: Unit): string {
  return unitSuffix[unit].trim();
}

/** Número no formato brasileiro (vírgula decimal), sem depender de Intl. */
export function formatNumber(value: number, unit: Unit): string {
  const decimals = unit === 'volt' ? 1 : 0;
  const text = value.toFixed(decimals).replace('.', ',');
  // Contadores (km, minutos) chegam a 65.535: separador de milhar ajuda a ler.
  return unit === 'km' || unit === 'minutes' ? text.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : text;
}

export function formatReading(reading: Reading<number>): { text: string; available: boolean } {
  switch (reading.status) {
    case 'OK':
      return {
        text: `${formatNumber(reading.value, reading.unit)}${unitSuffix[reading.unit]}`,
        available: true,
      };
    case 'STALE':
      return {
        text: `${formatNumber(reading.lastValue, reading.unit)}${unitSuffix[reading.unit]} (${copy.common.stale})`,
        available: true,
      };
    case 'UNSUPPORTED':
      return { text: copy.common.unavailable, available: false };
    case 'TIMEOUT':
      return { text: copy.common.noResponse, available: false };
    case 'NO_DATA':
      return { text: copy.common.noData, available: false };
    case 'INVALID':
      return { text: copy.common.invalid, available: false };
    case 'NOT_REQUESTED':
      return { text: copy.common.notRequested, available: false };
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

/** dd/mm/aaaa às hh:mm no fuso do aparelho. */
export function formatDateTime(epochMs: number): string {
  const d = new Date(epochMs);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
