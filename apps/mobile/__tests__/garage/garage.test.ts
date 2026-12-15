import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import {
  addCar,
  bumpOdometer,
  getGarage,
  MAX_CARS,
  parseGarage,
  removeVehicle,
  saveVehicle,
  setActiveCar,
  setOdometer,
  type Vehicle,
} from '@/vehicle/vehicle';

const cerato: Vehicle = {
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  transmission: 'AUTOMATIC',
  fuel: 'GASOLINE',
};
const argo: Vehicle = { ...cerato, make: 'Fiat', model: 'Argo', year: 2020 };

describe('garagem', () => {
  let prefs: MemoryPreferences;
  beforeEach(() => {
    prefs = new MemoryPreferences();
    setPreferencesForTests(prefs);
  });

  it('migra o carro único da versão anterior sem perder o cadastro', () => {
    prefs = new MemoryPreferences({ vehicle: JSON.stringify(cerato) });
    setPreferencesForTests(prefs);
    expect(getGarage()).toEqual({
      cars: [{ ...cerato, id: 'car-1', odometerKm: null, odometerAt: null }],
      activeId: 'car-1',
    });
    setOdometer(98_000, 1000);
    expect(prefs.get('vehicle')).toBeNull(); // migrado de vez
    expect(getGarage().cars[0]).toMatchObject({ id: 'car-1', model: 'Cerato', odometerKm: 98_000 });
  });

  it('leitura não confia: carro sem nome, id repetido, km absurdo e ativo inexistente', () => {
    const g = parseGarage(
      JSON.stringify({
        cars: [
          { ...cerato, id: 'a', odometerKm: -5, odometerAt: 1 },
          { ...argo, id: 'a' },
          { make: '', model: '', id: 'b' },
          { ...argo, id: 'c', odometerKm: 12_000, odometerAt: 5, vin: 'XYZ' },
        ],
        activeId: 'zzz',
      }),
    );
    expect(g.cars.map((c) => c.id)).toEqual(['a', 'c']);
    expect(g.cars[0]).toMatchObject({ odometerKm: null, odometerAt: null });
    expect(g.cars[1]).not.toHaveProperty('vin');
    expect(g.activeId).toBe('a');
    expect(parseGarage('{')).toEqual({ cars: [], activeId: null });
  });

  it('vários carros: adicionar, trocar o ativo, editar só o ativo', () => {
    saveVehicle(cerato);
    const first = getGarage().activeId;
    const second = addCar(argo);
    expect(getGarage().activeId).toBe(second);
    saveVehicle({ ...argo, engine: '1.3' });
    setActiveCar(first!);
    const g = getGarage();
    expect(g.activeId).toBe(first);
    expect(g.cars.find((c) => c.id === second)?.engine).toBe('1.3');
    expect(g.cars.find((c) => c.id === first)?.engine).toBe('1.6');
    setActiveCar('nao-existe');
    expect(getGarage().activeId).toBe(first);
  });

  it('remover devolve o id e nunca reaproveita ids (dados antigos não grudam no novo carro)', () => {
    saveVehicle(cerato);
    const removed = removeVehicle();
    expect(removed).toBeTruthy();
    expect(getGarage()).toEqual({ cars: [], activeId: null });
    expect(removeVehicle()).toBeNull();
    addCar(argo);
    expect(getGarage().activeId).not.toBe(removed);
  });

  it('garagem com no máximo 10 carros', () => {
    for (let i = 0; i < MAX_CARS; i++) expect(addCar(argo)).not.toBeNull();
    expect(addCar(argo)).toBeNull();
    expect(new Set(getGarage().cars.map((c) => c.id)).size).toBe(MAX_CARS);
  });

  it('km de serviço ou gasto só aumenta a quilometragem do painel, nunca diminui', () => {
    saveVehicle(cerato);
    const id = getGarage().activeId!;
    bumpOdometer(id, 50_000, 10);
    bumpOdometer(id, 40_000, 20);
    bumpOdometer(id, null, 30);
    expect(getGarage().cars[0]).toMatchObject({ odometerKm: 50_000, odometerAt: 10 });
    setOdometer(10_000_000, 40); // acima do máximo: ignorado
    expect(getGarage().cars[0]?.odometerKm).toBe(50_000);
  });
});
