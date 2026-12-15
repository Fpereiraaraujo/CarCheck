import { DTC_CATALOG, explainDtc, isManufacturerSpecific } from '@/copy/dtcCatalog';

const FORBIDDEN = /100% saudável|seguro para dirigir|tudo certo|pode rodar tranquilo/i;

describe('catálogo de códigos', () => {
  it('só tem códigos genéricos de motor (P0xxx e P2xxx) bem formados', () => {
    for (const code of Object.keys(DTC_CATALOG)) {
      expect(code).toMatch(/^P[02][0-9A-F]{3}$/);
      expect(isManufacturerSpecific(code)).toBe(false);
    }
  });

  it('todo item tem título, explicação e causas, sem frases proibidas', () => {
    for (const [code, e] of Object.entries(DTC_CATALOG)) {
      expect(e.title.length).toBeGreaterThan(5);
      expect(e.explanation.length).toBeGreaterThan(20);
      expect(e.causes.length).toBeGreaterThan(0);
      expect(`${code} ${e.title} ${e.explanation} ${e.causes.join(' ')}`).not.toMatch(FORBIDDEN);
    }
  });

  it('cobre os códigos dos cenários de demonstração', () => {
    for (const code of ['P0301', 'P0300', 'P0171', 'P0133', 'P0420']) {
      expect(explainDtc(code)).not.toBeNull();
    }
  });

  it('códigos de montadora nunca recebem explicação inventada', () => {
    expect(isManufacturerSpecific('P1345')).toBe(true);
    expect(isManufacturerSpecific('P3001')).toBe(true);
    expect(isManufacturerSpecific('P3400')).toBe(false);
    expect(isManufacturerSpecific('U1001')).toBe(true);
    expect(isManufacturerSpecific('B2AAA')).toBe(true);
    expect(isManufacturerSpecific('C0035')).toBe(false);
    expect(explainDtc('P1345')).toBeNull();
  });
});
