import type { Evidence } from '@/intelligence/context';
import { evidenceText } from '@/intelligence/evidenceText';

const ev = (over: Partial<Evidence>): Evidence => ({
  id: 'sensor:COOLANT_TEMP',
  label: '',
  status: 'OK',
  at: 1,
  source: 'ECU',
  value: null,
  unit: null,
  kind: null,
  ...over,
});

describe('valor de um dado na análise', () => {
  it('sai em português, com a unidade que a pessoa conhece', () => {
    expect(evidenceText(ev({ value: 92, unit: 'celsius' }))).toBe('92 °C');
    expect(evidenceText(ev({ value: 13.84, unit: 'volt' }))).toBe('13,8 V');
    expect(evidenceText(ev({ value: 11.234, unit: 'km/l' }))).toBe('11,2 km/l');
    expect(evidenceText(ev({ id: 'mil', value: true }))).toBe('Acesa');
    expect(evidenceText(ev({ id: 'dtc:P0301:7E8', value: 'STORED, PENDING' }))).toMatch(
      /^Confirmada, /,
    );
    expect(evidenceText(ev({ id: 'dtc:P0301:7E8', value: 'STORED' }))).not.toMatch(/STORED/);
  });

  it('sem valor não vira zero', () => {
    expect(evidenceText(ev({}))).toBe('Indisponível');
  });
});
