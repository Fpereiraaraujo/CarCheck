import { getCatalog } from '@/catalog/store';
import {
  carFromDescription,
  differsFrom,
  findBrand,
  modelQuery,
  quotePatch,
} from '@/features/purchase/fipeCar';
import type { FipeReference } from '@/features/purchase/marketPrice';

// Nomes como a tabela de janeiro de 2027 escreve.
const brands = [
  'Kia Motors',
  'VW - VolksWagen',
  'GM - Chevrolet',
  'Caoa Chery',
  'Caoa Chery/Chery',
];
const options = (names: string[]) => names.map((name, i) => ({ code: String(i), name }));
const split = (text: string) => carFromDescription(text, getCatalog());

it('acha a marca do jeito que a FIPE escreve e não chuta entre duas', () => {
  const list = options(brands);
  expect(findBrand(list, 'Kia')?.name).toBe('Kia Motors');
  expect(findBrand(list, 'Volkswagen')?.name).toBe('VW - VolksWagen');
  expect(findBrand(list, 'Chevrolet')?.name).toBe('GM - Chevrolet');
  expect(findBrand(list, 'Chery')).toBeNull();
  expect(findBrand(list, '')).toBeNull();
});

it('abre a lista de modelos filtrada só quando há algum parecido', () => {
  const models = options(['Cerato 1.6 16V Aut.', 'Sportage LX 2.0']);
  expect(modelQuery(models, 'Cerato')).toBe('Cerato');
  expect(modelQuery(models, 'Cerato Sedan')).toBe('cerato');
  expect(modelQuery(models, 'NEW SPORTAGE (2026)')).toBe('sportage');
  expect(modelQuery(models, 'Picanto')).toBe('');
});

it('separa marca, modelo e versão da descrição', () => {
  expect(split('Kia Motors Cerato 1.6 16V Aut.')).toEqual({
    make: 'KIA',
    model: 'CERATO',
    version: '1.6 16V Aut.',
  });
  expect(split('VW - VolksWagen AMAROK High.CD 2.0 16V TDI 4x4 Dies. Aut')).toMatchObject({
    make: 'VOLKSWAGEN',
    model: 'AMAROK',
  });
  expect(split('Marca Nova Carro X')).toEqual({
    make: '',
    model: 'Marca Nova Carro X',
    version: '',
  });
});

it('percebe ano, marca ou modelo diferente, e ignora campo vazio', () => {
  const quote = { description: 'Kia Motors Cerato 1.6 16V Aut.', modelYear: 2011 };
  expect(differsFrom(quote, { make: 'Kia', model: 'Cerato', year: 2011 })).toBe(false);
  expect(differsFrom(quote, { make: '', model: '', year: null })).toBe(false);
  expect(differsFrom(quote, { make: 'KIA', model: 'Novo Cerato (2017)', year: 2011 })).toBe(false);
  expect(differsFrom(quote, { make: 'Kia', model: 'Cerato', year: 2012 })).toBe(true);
  expect(differsFrom(quote, { make: 'Fiat', model: 'Argo', year: null })).toBe(true);
});

it('a cotação preenche o que faltava no laudo e zero km não vira ano', () => {
  const reference = {
    description: 'Kia Motors Cerato 1.6 16V Aut.',
    modelYear: 32000,
    fuel: 'Gasolina',
  } as FipeReference;
  const patch = quotePatch({ reference, brandId: null, modelId: null }, null, 5);
  expect(patch).toMatchObject({ make: 'KIA', model: 'CERATO', year: '', fuel: 'Gasolina' });
  expect(patch.fipe).toMatchObject({ reference, verifiedAt: 5 });
});
