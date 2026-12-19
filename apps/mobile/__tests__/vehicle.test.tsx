import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { draftToVehicle } from '@/features/vehicle/VehicleScreen';
import { VehicleForm } from '@/features/vehicleSetup/VehicleForm';
import { vehicleDetails } from '@/features/vehicle/vehicleText';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { parseVehicle, validYear, vehicleName, type Vehicle } from '@/vehicle/vehicle';

const cerato: Vehicle = {
  make: 'Kia',
  model: 'Cerato',
  year: 2011,
  engine: '1.6',
  transmission: 'AUTOMATIC',
  fuel: 'GASOLINE',
};

const draft = (patch: Partial<Parameters<typeof draftToVehicle>[0]> = {}) => ({
  make: 'Kia',
  model: 'Cerato',
  year: '2011',
  engine: '1.6',
  transmission: 'AUTOMATIC' as const,
  fuel: null,
  ...patch,
});

describe('meu carro', () => {
  beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

  it('nome e detalhes só com o que foi preenchido', () => {
    expect(vehicleName(cerato)).toBe('Kia Cerato 2011');
    expect(vehicleDetails(cerato)).toBe('Motor 1.6 · Automático · Gasolina');
    expect(vehicleDetails({ ...cerato, engine: '', fuel: null })).toBe('Automático');
  });

  it('valida o rascunho: precisa de marca ou modelo; ano plausível ou vazio', () => {
    expect(draftToVehicle(draft(), 2026)).toEqual({ vehicle: { ...cerato, fuel: null } });
    expect(draftToVehicle(draft({ make: ' ', model: '' }), 2026)).toEqual({
      error: copy.vehicle.needName,
    });
    expect(draftToVehicle(draft({ year: '1980' }), 2026)).toEqual({
      error: copy.vehicle.badYear(1996, 2027),
    });
    expect(draftToVehicle(draft({ year: '' }), 2026)).toMatchObject({ vehicle: { year: null } });
  });

  it('leitura do armazenamento não confia nos dados', () => {
    expect(parseVehicle('{quebrado')).toBeNull();
    expect(parseVehicle(JSON.stringify({ make: '', model: '' }))).toBeNull();
    expect(
      parseVehicle(
        JSON.stringify({ make: 'Kia', model: 'Cerato', year: 3000, transmission: 'X', vin: 'ABC' }),
        2026,
      ),
    ).toEqual({
      make: 'Kia',
      model: 'Cerato',
      year: null,
      engine: '',
      transmission: null,
      fuel: null,
    });
    expect(validYear('2011', 2026)).toBe(2011);
  });

  it('cadastra pelo formulário manual, sem pedir placa ou chassi', async () => {
    const saved: Vehicle[] = [];
    await render(
      <VehicleForm
        initial={null}
        onSave={(v) => {
          saved.push(v);
          return null;
        }}
        onCancel={() => undefined}
      />,
    );
    expect(screen.queryByText(/placa|chassi|vin/i)).toBeNull();
    await fireEvent.changeText(screen.getByTestId('vehicle-make'), 'Kia');
    await fireEvent.changeText(screen.getByTestId('vehicle-model'), 'Cerato');
    await fireEvent.changeText(screen.getByTestId('vehicle-year'), '20a11');
    await fireEvent.changeText(screen.getByTestId('vehicle-version'), 'EX');
    await fireEvent.press(screen.getByTestId('vehicle-transmission-AUTOMATIC'));
    await fireEvent.press(screen.getByTestId('vehicle-save'));
    expect(saved).toEqual([
      {
        make: 'Kia',
        model: 'Cerato',
        year: 2011,
        version: 'EX',
        engine: '',
        transmission: 'AUTOMATIC',
        fuel: null,
      },
    ]);
  });

  it('formulário vazio mostra o erro e não salva', async () => {
    const onSave = jest.fn(() => null);
    await render(<VehicleForm initial={null} onSave={onSave} onCancel={() => undefined} />);
    await fireEvent.press(screen.getByTestId('vehicle-save'));
    expect(screen.getByTestId('vehicle-error')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('versão e vínculo com o catálogo são lidos com cuidado', () => {
    const v = parseVehicle(
      JSON.stringify({
        ...cerato,
        version: '  EX 1.6  ',
        catalog: { packId: 'p', makeId: 'kia', modelId: 'cerato', versionId: 'v1' },
      }),
    );
    expect(v?.version).toBe('EX 1.6');
    expect(v?.catalog).toEqual({ packId: 'p', makeId: 'kia', modelId: 'cerato', versionId: 'v1' });
    expect(parseVehicle(JSON.stringify({ ...cerato, catalog: { packId: 'p' } }))).toEqual(cerato);
  });
});
