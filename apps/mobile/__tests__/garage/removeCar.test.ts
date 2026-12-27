import { getAlertRules, setAlertRule } from '@/obd/alertRules';
import { parseBatteryLog, saveBatteryTest, type BatteryRecord } from '@/battery/batteryTest';
import { getClears, recordClear } from '@/dtcClear/clearLog';
import { removeCarAndData } from '@/features/vehicleSetup/carActions';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';
import { addCar } from '@/vehicle/vehicle';

const vehicle = {
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '',
  transmission: null,
  fuel: null,
};

it('remover o carro leva os dados dele e deixa os do outro', () => {
  setPreferencesForTests(new MemoryPreferences());
  const a = addCar(vehicle)!;
  const b = addCar({ ...vehicle, model: 'Rio' })!;
  const measure = { volts: 12.5, verdict: 'RESTING_OK', tone: 'ok' } as const;
  const record = (carId: string, at: number): BatteryRecord => ({
    at,
    carId,
    origin: 'REAL',
    resting: measure,
    crank: measure,
    charging: measure,
  });
  saveBatteryTest(record(a, 1));
  saveBatteryTest(record(b, 2));
  setAlertRule(a, 'COOLANT_TEMP', { above: 100 });

  recordClear({ at: 1, codes: ['P0301'], origin: 'REAL', carId: a });
  recordClear({ at: 2, codes: ['P0301'], origin: 'REAL', carId: b });

  removeCarAndData(a);

  expect(parseBatteryLog(preferences().get('battery.tests')).map((r) => r.carId)).toEqual([b]);
  expect(getAlertRules(a)).toEqual({});
  expect(getClears().map((r) => r.carId)).toEqual([b]);
});
