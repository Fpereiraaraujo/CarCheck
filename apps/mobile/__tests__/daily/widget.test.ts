import type { ItemStatus } from '@/maintenance/maintenance';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { setDocumentDue } from '@/documents/documents';
import { addCar } from '@/vehicle/vehicle';
import { currentDue } from '@/widget/due';
import { pickService, readSnapshot, widgetLines, writeSnapshot } from '@/widget/snapshot';

const item = (p: Partial<ItemStatus>): ItemStatus =>
  ({
    item: 'OIL',
    status: 'OK',
    interval: { km: 10000, months: 12 },
    custom: false,
    last: null,
    dueKm: null,
    dueAt: null,
    remainingKm: null,
    remainingDays: null,
    ...p,
  }) as ItemStatus;

describe('widget da tela inicial', () => {
  beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

  it('escolhe o item mais urgente', () => {
    expect(
      pickService([item({ remainingKm: 3000 }), item({ item: 'TIRE_ROTATION', status: 'OVERDUE' })])
        ?.item,
    ).toBe('TIRE_ROTATION');
    expect(
      pickService([item({ remainingKm: 3000 }), item({ item: 'AIR_FILTER', remainingKm: 800 })])
        ?.item,
    ).toBe('AIR_FILTER');
    expect(pickService([item({ status: 'UNKNOWN' })])).toBeNull();
    // Muitos km de folga não escondem um prazo que vence antes.
    expect(
      pickService([
        item({ remainingKm: 3000 }),
        item({ item: 'BRAKE_FLUID', remainingKm: null, remainingDays: 40 }),
      ])?.item,
    ).toBe('BRAKE_FLUID');
  });

  it('vencimento aparece com a conta do dia, sem precisar abrir o app', () => {
    const day = (d: number) => new Date(2027, 0, d, 9).getTime();
    expect(currentDue(day(1))).toBeNull();
    const car = addCar({
      make: 'Kia',
      model: 'Cerato',
      year: 2011,
      engine: '1.6',
      transmission: null,
      fuel: null,
    })!;
    setDocumentDue(car, 'IPVA', day(20));
    const line = (now: number) =>
      widgetLines({ carName: 'Kia', lastCheck: null, service: currentDue(now), alerts: 0 }, now)
        .service;
    expect(line(day(18))).toBe('IPVA: em 2 dias');
    expect(line(day(20))).toBe('IPVA: vence hoje');
    expect(line(day(21))).toBe('IPVA: data vencida');
  });

  it('linhas do widget, sem carro e com carro', () => {
    expect(widgetLines(null, 0).check).toMatch(/cadastrar/);
    const now = new Date(2026, 11, 19, 10).getTime();
    const l = widgetLines(
      {
        carName: 'Kia Cerato 2011',
        lastCheck: { at: now - 3600_000, faults: 2, simulated: false },
        service: { item: 'Óleo', status: 'SOON', remainingKm: 800, remainingDays: null },
        alerts: 1,
      },
      now,
    );
    expect(l.title).toBe('Kia Cerato 2011');
    expect(l.check).toMatch(/2 códigos/);
    expect(l.service).toBe('Óleo: em 800 km');
    expect(l.alerts).toBe('1 alerta');
    const byDate = { item: 'Óleo', status: 'SOON', remainingKm: 8000, remainingDays: 3 } as const;
    expect(
      widgetLines({ carName: 'Kia', lastCheck: null, service: byDate, alerts: 0 }, now).service,
    ).toBe('Óleo: em 3 dias');
  });

  it('só diz "sem códigos" quando a verificação leu tudo', () => {
    const now = new Date(2026, 11, 19, 10).getTime();
    const line = (clean?: boolean) =>
      widgetLines(
        {
          carName: 'Kia',
          lastCheck: {
            at: now,
            faults: 0,
            simulated: false,
            ...(clean === undefined ? {} : { clean }),
          },
          service: null,
          alerts: 0,
        },
        now,
      ).check;
    expect(line(true)).toMatch(/sem códigos/);
    expect(line(false)).toMatch(/leitura incompleta/);
    // Resumo guardado por uma versão antiga: não sabe, então não afirma.
    expect(line()).toMatch(/leitura incompleta/);
  });

  it('só regrava quando muda', () => {
    const s = { carName: 'X', lastCheck: null, service: null, alerts: 0 };
    expect(writeSnapshot(s)).toBe(true);
    expect(writeSnapshot(s)).toBe(false);
    expect(readSnapshot()).toEqual(s);
  });
});
