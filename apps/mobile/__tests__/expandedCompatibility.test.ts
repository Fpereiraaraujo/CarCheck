import { forCar, loadProfiles, saveProfile } from '@/features/expanded/compatibility';
import { MemoryPreferences } from '@/preferences/preferences';
import type { Car } from '@/vehicle/vehicle';

const car: Car = {
  id: 'car-a',
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  transmission: 'AUTOMATIC',
  fuel: 'GASOLINE',
  odometerKm: null,
  odometerAt: null,
};
const evidence = { advertised: [0x0d, 0x5c], queriedBases: [0, 32, 64] };

describe('base de compatibilidade local', () => {
  it('guarda somente a observação real, por carro, versão cadastrada e protocolo', () => {
    const store = new MemoryPreferences();
    expect(saveProfile(car, 'CAN', evidence, 'SIMULATED', 1, store)).toBe(false);
    expect(saveProfile(car, 'CAN', evidence, 'REPLAY', 1, store)).toBe(false);
    expect(loadProfiles(store)).toEqual([]);
    expect(saveProfile(car, 'CAN', evidence, 'REAL', 1, store)).toBe(true);
    expect(saveProfile(car, 'CAN', { ...evidence, advertised: [0x0d] }, 'REAL', 2, store)).toBe(
      true,
    );
    expect(saveProfile(car, 'ISO 9141-2', evidence, 'REAL', 3, store)).toBe(true);
    expect(forCar(car, loadProfiles(store))).toHaveLength(2);
    expect(forCar({ ...car, id: 'car-b' }, loadProfiles(store))).toEqual([]);
    expect(forCar({ ...car, engine: '2.0' }, loadProfiles(store))).toEqual([]);
    expect(forCar({ ...car, year: 2012 }, loadProfiles(store))).toEqual([]);
    expect(
      forCar(car, loadProfiles(store)).find((p) => p.protocol === 'CAN')?.evidence.advertised,
    ).toEqual([0x0d]);
  });
  it('não registra mapa ausente, protocolo ausente ou veículo incompleto', () => {
    const store = new MemoryPreferences();
    expect(saveProfile(car, null, evidence, 'REAL', 1, store)).toBe(false);
    expect(saveProfile(car, 'CAN', undefined, 'REAL', 1, store)).toBe(false);
    expect(saveProfile({ ...car, year: null }, 'CAN', evidence, 'REAL', 1, store)).toBe(false);
    expect(
      saveProfile(car, 'CAN', { advertised: [256], queriedBases: [0] }, 'REAL', 1, store),
    ).toBe(false);
    expect(loadProfiles(store)).toEqual([]);
  });
  it('não anuncia perfil salvo quando o armazenamento não persiste a observação', () => {
    const store = new MemoryPreferences();
    jest.spyOn(store, 'set').mockImplementation(() => undefined);
    expect(saveProfile(car, 'CAN', evidence, 'REAL', 1, store)).toBe(false);
    expect(loadProfiles(store)).toEqual([]);
  });
  it('descarta perfis inválidos sem transformá-los em compatibilidade confirmada', () => {
    const store = new MemoryPreferences({ 'expanded.profiles': '[null,{},"CAN"]' });
    expect(loadProfiles(store)).toEqual([]);
    store.set('expanded.profiles', '{');
    expect(loadProfiles(store)).toEqual([]);
  });
});
