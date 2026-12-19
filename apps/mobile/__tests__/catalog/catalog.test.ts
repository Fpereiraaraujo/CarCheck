import {
  catalogStats,
  normalizeText,
  parseCatalogPack,
  parseCatalogValue,
  resolveSelection,
  searchByName,
} from '@/catalog/catalog';
import {
  getCatalog,
  installCatalogPack,
  removeInstalledCatalog,
  setBundledCatalogForTests,
} from '@/catalog/store';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

import { testPack } from './fixture';

describe('catálogo de veículos', () => {
  beforeEach(() => {
    setPreferencesForTests(new MemoryPreferences());
    setBundledCatalogForTests({ schema: 1, id: 'empty', version: 0, sources: [], makes: [] });
  });

  it('lê o pacote, ordena por nome e conta os itens', () => {
    const pack = parseCatalogValue(testPack)!;
    expect(pack.makes.map((m) => m.name)).toEqual(['Citroën', 'Kia']);
    expect(pack.makes[1]!.models.map((m) => m.name)).toEqual(['Cerato', 'Soul']);
    expect(pack.makes[1]!.models[0]!.years.map((y) => y.year)).toEqual([2012, 2011]);
    expect(catalogStats(pack)).toEqual({ makes: 2, models: 3, versions: 5 });
  });

  it('não confia no pacote: formato errado, itens sem nome, ano sem versão, specs desconhecidas', () => {
    expect(parseCatalogPack('{quebrado')).toBeNull();
    expect(parseCatalogPack(JSON.stringify({ ...testPack, schema: 2 }))).toBeNull();
    expect(parseCatalogPack(JSON.stringify({ ...testPack, version: 1.5 }))).toBeNull();
    const pack = parseCatalogValue({
      ...testPack,
      makes: [
        { id: '', name: 'Sem id', models: [] },
        {
          id: 'x',
          name: 'Marca X',
          models: [
            {
              id: 'x1',
              name: 'Modelo',
              years: [
                { year: 2010, versions: [] },
                { year: 1800, versions: [{ id: 'a', name: 'A' }] },
                {
                  year: 2011,
                  versions: [
                    { id: 'a', name: 'A', transmission: 'TURBO', fuel: 'NUCLEAR', engine: 7 },
                    { id: 'a', name: 'Repetida' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    })!;
    expect(pack.makes).toHaveLength(1);
    const years = pack.makes[0]!.models[0]!.years;
    expect(years.map((y) => y.year)).toEqual([2011]);
    expect(years[0]!.versions).toEqual([
      { id: 'a', name: 'A', engine: null, transmission: null, fuel: null },
    ]);
  });

  it('busca sem acento, em qualquer ordem, com quem começa pelo texto primeiro', () => {
    expect(normalizeText('  Citroën C4-Cactus ')).toBe('citroen c4 cactus');
    const names = ['Gran Siena', 'Siena', 'Palio Weekend', 'Siena Attractive'];
    expect(searchByName(names, 'siena', (n) => n)).toEqual([
      'Siena',
      'Siena Attractive',
      'Gran Siena',
    ]);
    expect(searchByName(names, 'weekend palio', (n) => n)).toEqual(['Palio Weekend']);
    expect(searchByName(names, '', (n) => n)).toEqual(names);
  });

  it('acha a escolha no pacote e devolve null quando ela sumiu', () => {
    const pack = parseCatalogValue(testPack)!;
    const sel = { makeId: 'kia', modelId: 'kia-cerato', year: 2011, versionId: 'v-cerato-a' };
    expect(resolveSelection(pack, sel)?.version.name).toBe('Versão A');
    expect(resolveSelection(pack, { ...sel, year: 2012 })).toBeNull();
  });

  it('instala só pacote válido, com veículos e mais novo; dá para voltar ao embutido', () => {
    expect(getCatalog().makes).toHaveLength(0);
    expect(installCatalogPack('lixo')).toEqual({ ok: false, reason: 'INVALID' });
    expect(installCatalogPack(JSON.stringify({ ...testPack, makes: [] }))).toEqual({
      ok: false,
      reason: 'EMPTY',
    });
    expect(installCatalogPack(JSON.stringify(testPack))).toEqual({
      ok: true,
      version: testPack.version,
    });
    expect(getCatalog().id).toBe('test-pack');
    expect(installCatalogPack(JSON.stringify(testPack))).toEqual({
      ok: false,
      reason: 'NOT_NEWER',
    });
    removeInstalledCatalog();
    expect(getCatalog().id).toBe('empty');
  });

  it('embutido mais novo que o instalado vence', () => {
    installCatalogPack(JSON.stringify(testPack));
    setBundledCatalogForTests({ ...testPack, id: 'bundled', version: testPack.version + 1 });
    expect(getCatalog().id).toBe('bundled');
  });
});

describe('pacote embutido no app', () => {
  it('é válido, cita a fonte e não traz logotipo sem autorização', () => {
    const pack = parseCatalogValue(require('../../assets/catalog/catalog.json'))!;
    expect(pack).not.toBeNull();
    expect(pack.id).toBe('br-inmetro-pbe');
    expect(pack.sources[0]?.name).toMatch(/Inmetro/);
    expect(pack.sources[0]?.url).toMatch(/^https:\/\/www\.gov\.br\/inmetro\//);
    expect(catalogStats(pack).versions).toBeGreaterThan(1000);
    expect(pack.makes.every((m) => m.logo === null)).toBe(true);
    // O carro de teste do projeto está lá como a tabela de 2011 descreve.
    const cerato = pack.makes
      .find((m) => m.id === 'kia')
      ?.models.find((m) => m.name.toLowerCase() === 'cerato')
      ?.years.find((y) => y.year === 2011);
    expect(cerato?.versions).toContainEqual(
      expect.objectContaining({
        engine: '1.6 - 16V',
        transmission: 'AUTOMATIC',
        gearbox: 'A-6',
        fuel: 'GASOLINE',
      }),
    );
  });
});
