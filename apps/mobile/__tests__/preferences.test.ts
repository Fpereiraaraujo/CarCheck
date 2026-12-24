import { storagePreferences, type KeyValueStorage } from '@/preferences/preferences';

function fake(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  let failing = 0;
  let reads = 0;
  const storage: KeyValueStorage = {
    getItemSync: (k) => {
      reads++;
      if (failing > 0) {
        failing--;
        throw new Error('database is locked');
      }
      return data.get(k) ?? null;
    },
    setItemSync: (k, v) => void data.set(k, v),
    removeItemSync: (k) => data.delete(k),
  };
  return { data, storage, fail: (n: number) => (failing = n), reads: () => reads };
}

describe('preferências no celular', () => {
  it('lê do banco uma vez só, grava e apaga', () => {
    const f = fake({ 'carcheck.expenses': '[1]' });
    const p = storagePreferences(f.storage);
    expect(p.get('expenses')).toBe('[1]');
    expect(p.get('expenses')).toBe('[1]');
    expect(p.get('garage')).toBeNull();
    expect(p.get('garage')).toBeNull();
    expect(f.reads()).toBe(2);
    p.set('expenses', '[1,2]');
    expect(p.get('expenses')).toBe('[1,2]');
    expect(f.data.get('carcheck.expenses')).toBe('[1,2]');
    p.remove('expenses');
    expect(p.get('expenses')).toBeNull();
    expect(f.data.has('carcheck.expenses')).toBe(false);
  });

  it('banco ocupado por um instante: tenta de novo', () => {
    const f = fake({ 'carcheck.expenses': '[1]' });
    f.fail(1);
    expect(storagePreferences(f.storage).get('expenses')).toBe('[1]');
  });

  it('não conseguiu ler: nada novo é gravado por cima do que está no celular', () => {
    const f = fake({ 'carcheck.expenses': '[1,2,3]' });
    f.fail(2);
    const p = storagePreferences(f.storage);
    expect(p.get('expenses')).toBeNull();
    p.set('expenses', '[4]');
    expect(p.get('expenses')).toBe('[4]');
    expect(f.data.get('carcheck.expenses')).toBe('[1,2,3]');
    // As outras chaves seguem normais.
    p.set('garage', '{}');
    expect(f.data.get('carcheck.garage')).toBe('{}');
  });

  it('gravou sem ler antes e o banco não abre: também não passa por cima', () => {
    const f = fake({ 'carcheck.expenses': '[1,2,3]' });
    f.fail(2);
    storagePreferences(f.storage).set('expenses', '[4]');
    expect(f.data.get('carcheck.expenses')).toBe('[1,2,3]');
  });
});
