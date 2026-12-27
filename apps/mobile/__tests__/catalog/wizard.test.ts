import { parseCatalogValue } from '@/catalog/catalog';
import {
  afterWelcome,
  chooseMake,
  chooseModel,
  chooseVersion,
  chooseYear,
  initialWizard,
  manualSeed,
  previousStep,
  toManual,
  vehicleFromSelection,
} from '@/features/vehicleSetup/wizard';
import type { Car } from '@/vehicle/vehicle';

import { testPack } from './fixture';

const pack = parseCatalogValue(testPack)!;
const empty = { ...pack, makes: [] };

describe('cadastro em passos', () => {
  it('começa nas boas-vindas, na marca ou no manual (catálogo vazio)', () => {
    expect(initialWizard(pack, { welcome: true }).step).toBe('welcome');
    expect(initialWizard(pack, { welcome: false }).step).toBe('make');
    expect(initialWizard(empty, { welcome: false }).step).toBe('manual');
    expect(initialWizard(pack, { welcome: false, manual: true }).step).toBe('manual');
    expect(afterWelcome(pack).step).toBe('make');
    expect(afterWelcome(empty).step).toBe('manual');
  });

  it('cada escolha limpa as de baixo quando muda', () => {
    let s = initialWizard(pack, { welcome: false });
    s = chooseMake(s, 'kia');
    s = chooseModel(s, 'kia-cerato');
    s = chooseYear(s, 2011);
    s = chooseVersion(s, 'v-cerato-a');
    expect(s).toEqual({
      step: 'confirm',
      makeId: 'kia',
      modelId: 'kia-cerato',
      year: 2011,
      versionId: 'v-cerato-a',
    });
    // Voltar à marca e tocar na mesma mantém o resto; outra marca zera.
    expect(chooseMake({ ...s, step: 'make' }, 'kia').modelId).toBe('kia-cerato');
    expect(chooseMake({ ...s, step: 'make' }, 'citroen')).toMatchObject({
      modelId: null,
      year: null,
      versionId: null,
    });
    expect(chooseYear({ ...s, step: 'year' }, 2012).versionId).toBeNull();
  });

  it('voltar segue a ordem e sai da tela no primeiro passo', () => {
    const s = {
      step: 'year' as const,
      makeId: 'kia',
      modelId: 'kia-cerato',
      year: null,
      versionId: null,
    };
    expect(previousStep(s, false)?.step).toBe('model');
    expect(previousStep({ ...s, step: 'make' }, false)).toBeNull();
    expect(previousStep({ ...s, step: 'make' }, true)?.step).toBe('welcome');
    expect(previousStep({ ...s, step: 'manual' }, false)).toBeNull();
    // Veio da lista de versões: volta para ela, com as escolhas.
    expect(previousStep(toManual({ ...s, step: 'version' }), true)).toMatchObject({
      step: 'version',
      makeId: s.makeId,
      modelId: s.modelId,
    });
  });

  it('copia só o que a fonte trouxe: nada de motor, câmbio ou combustível inventado', () => {
    const base = { step: 'confirm' as const, makeId: 'kia', modelId: 'kia-cerato', year: 2011 };
    expect(vehicleFromSelection(pack, { ...base, versionId: 'v-cerato-a' })).toEqual({
      make: 'Kia',
      model: 'Cerato',
      year: 2011,
      version: 'Versão A',
      engine: '1.6',
      transmission: 'AUTOMATIC',
      fuel: null,
      catalog: {
        packId: 'test-pack',
        makeId: 'kia',
        modelId: 'kia-cerato',
        versionId: 'v-cerato-a',
      },
    });
    expect(vehicleFromSelection(pack, { ...base, versionId: 'v-cerato-b' })).toMatchObject({
      engine: '',
      transmission: null,
      fuel: null,
    });
    expect(vehicleFromSelection(pack, { ...base, versionId: 'nao-existe' })).toBeNull();
  });

  it('"não encontrei" leva o que já foi escolhido para o manual', () => {
    expect(
      manualSeed(pack, {
        step: 'year',
        makeId: 'kia',
        modelId: 'kia-cerato',
        year: 2011,
        versionId: null,
      }),
    ).toEqual({ make: 'Kia', model: 'Cerato', year: 2011 });
    expect(
      manualSeed(pack, { step: 'make', makeId: null, modelId: null, year: null, versionId: null }),
    ).toEqual({});
  });

  it('editar carro do catálogo abre na conferência; se a escolha sumiu, recomeça', () => {
    const car: Car = {
      id: 'car-1',
      make: 'Kia',
      model: 'Cerato',
      year: 2011,
      engine: '1.6',
      transmission: 'AUTOMATIC',
      fuel: null,
      version: 'Versão A',
      catalog: {
        packId: 'test-pack',
        makeId: 'kia',
        modelId: 'kia-cerato',
        versionId: 'v-cerato-a',
      },
      odometerKm: null,
      odometerAt: null,
    };
    expect(initialWizard(pack, { welcome: false, car }).step).toBe('confirm');
    expect(
      initialWizard(pack, {
        welcome: false,
        car: { ...car, catalog: { ...car.catalog!, versionId: 'sumiu' } },
      }).step,
    ).toBe('make');
  });
});
