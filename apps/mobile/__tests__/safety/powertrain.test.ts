import { canMoveWithEngineOff } from '@/vehicle/powertrain';
import type { Vehicle } from '@/vehicle/vehicle';

const car = (model: string, engine = '', version?: string): Vehicle => ({
  make: 'X',
  model,
  year: 2020,
  engine,
  transmission: null,
  fuel: null,
  ...(version ? { version } : {}),
});

describe('carro que pode andar com o motor em rotação 0 (ADR 0026)', () => {
  it.each([
    car('CIVIC HYBRID'),
    car('Corolla', '1.8 Híbrido'),
    car('COROLLA CROSS', '1.8-16V', 'XRV HYBRID'),
    car('Tiggo 5X', '1.5 MHEV'),
    car('C10', '1.5L - 16V / Eletrico', 'REEV'),
    car('e-tron', 'Elétrico'),
    car('Prius'),
    car('Onix', '1.0 Start-Stop'),
    car('Onix', '1.0 start stop'),
  ])('reconhece $model $engine', (c) => expect(canMoveWithEngineOff(c)).toBe(true));

  it.each([
    car('Cerato', '1.6 16V'),
    car('Chevette', '1.6'),
    car('S10', '2.8 Turbo', 'High Country'),
    car('Prisma', '1.4', 'LTZ'),
  ])('não confunde $model', (c) => expect(canMoveWithEngineOff(c)).toBe(false));

  it('sem carro cadastrado não trava', () => expect(canMoveWithEngineOff(null)).toBe(false));
});
