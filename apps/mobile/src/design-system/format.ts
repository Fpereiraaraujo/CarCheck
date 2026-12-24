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
  kpa: ' kPa',
  'g/s': ' g/s',
  'l/h': ' L/h',
  degree: '°',
  none: '',
};

/** Valor com a unidade, no mesmo formato das outras telas (ex.: "15%", "92 °C"). */
export function withUnit(value: number, unit: Unit): string {
  return `${formatNumber(value, unit)}${unitSuffix[unit]}`;
}

/** Unidade sozinha, para mostrar abaixo do número (ex.: "rpm", "°C"). */
export function unitLabel(unit: Unit): string {
  return unitSuffix[unit].trim();
}

/** Número no formato brasileiro (vírgula decimal), sem depender de Intl. */
export function formatNumber(value: number, unit: Unit): string {
  const decimals = unit === 'volt' || unit === 'g/s' || unit === 'degree' ? 1 : 0;
  const fixed = value.toFixed(decimals);
  // "-0" depois de arredondar vira "0"; o sinal de menos tipográfico (−) não fica separado
  // do número na fonte com algarismos tabulares, como o hífen ficava.
  const text = (/^-0(\.0+)?$/.test(fixed) ? fixed.slice(1) : fixed)
    .replace('-', '\u2212')
    .replace('.', ',');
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

/** "Hoje, 21:05", "Ontem, 18:40" ou "12/12/2026, 09:10" (fuso do aparelho). */
export function formatShortWhen(epochMs: number, now: number): string {
  const d = new Date(epochMs);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const day = (t: number) => {
    const x = new Date(t);
    return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  };
  const diff = Math.round((day(now) - day(epochMs)) / 86_400_000);
  if (diff === 0) return `${copy.common.today}, ${time}`;
  if (diff === 1) return `${copy.common.yesterday}, ${time}`;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${time}`;
}

/**
 * Texto "a · b · c" que só quebra depois do ponto: "R$ 0,52/km" não se parte e nenhuma linha
 * começa com "·". Trechos longos (nomes, observações) continuam quebrando normalmente.
 */
export function keepTogether(text: string): string {
  return text
    .split(' · ')
    .map((part) => (part.length <= 18 ? part.replace(/ /g, '\u00A0') : part))
    .join('\u00A0· ');
}

/** dd/mm/aaaa no fuso do aparelho. */
export function formatDate(epochMs: number): string {
  const d = new Date(epochMs);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/**
 * "dd/mm/aaaa" → meio-dia daquela data no fuso do aparelho (meio-dia evita escorregar de dia
 * com horário de verão). null se inválida, antes de 1990 ou depois de `now`.
 */
export function parseDate(text: string, now: number): number | null {
  // Oito números sem barra ("24122026") também são uma data completa.
  const m =
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim()) ??
    /^(\d{2})(\d{2})(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  if (year < 1990) return null;
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  return d.getTime() <= endOfToday.getTime() ? d.getTime() : null;
}

/**
 * Data sendo digitada: o teclado de números do Android não tem "/", então as barras entram
 * sozinhas. Ao apagar, o texto fica como a pessoa deixou.
 */
export function typeDate(before: string, text: string): string {
  if (text.length <= before.length) return text;
  const digits = text
    .replace(/^(\d)\D/, '0$1/')
    .replace(/^(\d{2})\D?(\d)\D/, '$1/0$2/')
    .replace(/\D/g, '')
    .slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

/** Vencimento "dd/mm/aaaa": até 5 anos atrás ou à frente. null se inválido. */
export function parseFutureDate(text: string, now: number): number | null {
  const limit = new Date(now);
  limit.setFullYear(limit.getFullYear() + 5);
  const at = parseDate(text, limit.getTime());
  const oldest = new Date(now);
  oldest.setFullYear(oldest.getFullYear() - 5);
  return at !== null && at >= oldest.getTime() ? at : null;
}

/** 12400 → "12.400". */
export function formatThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Km digitado ("12.400" ou "12400") → número. null se vazio; 'INVALID' se não for km. */
export function parseKm(text: string): number | null | 'INVALID' {
  const digits = text.replace(/\./g, '').trim();
  if (!digits) return null;
  if (!/^\d{1,7}$/.test(digits)) return 'INVALID';
  return Number(digits);
}

/** Hora atual fora do corpo do componente (regra de pureza do React Compiler). */
export const nowMs = (): number => Date.now();

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Hora com segundos (ex.: "14:05:09"), para leituras ao vivo. */
export function formatClock(epochMs: number): string {
  const d = new Date(epochMs);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
