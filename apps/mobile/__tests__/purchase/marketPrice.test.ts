import { scalePosition } from '@/features/purchase/PurchaseParts';
import {
  comparePrice,
  parseBrlMinor,
  parseFipeReference,
  referenceFreshness,
} from '@/features/purchase/marketPrice';

test('preço em centavos preserva a precisão e não trata texto inválido como zero', () => {
  expect(parseBrlMinor('R$ 40.500,00')).toBe(4050000);
  expect(parseBrlMinor('38.000')).toBe(3800000);
  expect(parseBrlMinor('')).toBeNull();
  expect(parseBrlMinor('3.8')).toBe('INVALID');
  expect(parseBrlMinor('-1')).toBe('INVALID');
  expect(comparePrice(3800000, 4050000)).toEqual({
    differenceMinor: -250000,
    differencePercent: -6.172839506172839,
    relative: 'below',
  });
  expect(comparePrice(1, 0)).toBeNull();
});

test('a competência anterior permanece identificada como desatualizada', () => {
  const now = new Date(2026, 11, 19).getTime();
  expect(referenceFreshness('novembro de 2026', now)).toBe('OLDER');
  expect(referenceFreshness('dezembro de 2026', now)).toBe('CURRENT');
  expect(referenceFreshness('não informada', now)).toBe('UNKNOWN');
});

test('referência FIPE conserva código e ID de ano-combustível, com ausência explícita', () => {
  const price = {
    provider: 'PARALLELUM',
    currency: 'BRL',
    fipeCode: '001234-5',
    yearId: '2019-1',
    modelYear: 2019,
    referenceId: '300',
    description: 'Veículo sintético',
    fuel: 'Gasolina',
    referenceMonth: 'dezembro de 2026',
    valueMinor: 4050000,
    retrievedAt: 1000,
  };
  expect(parseFipeReference(price)).toEqual(price);
  expect(parseFipeReference({ ...price, modelYear: 2020 })).toBeNull();
  expect(parseFipeReference({ ...price, valueMinor: 0 })).toBeNull();
});

it('régua do preço: FIPE no meio e marcador preso nas pontas', () => {
  expect(scalePosition(0)).toBe(0.5);
  expect(scalePosition(-15)).toBe(0.25);
  expect(scalePosition(-80)).toBe(0);
  expect(scalePosition(300)).toBe(1);
});
