import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { BackHandler } from 'react-native';

import { setBundledCatalogForTests } from '@/catalog/store';
import { copy } from '@/copy/pt-BR';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { getGarage } from '@/vehicle/vehicle';

import { testPack } from './fixture';

jest.setTimeout(30_000);
jest.mock('react-native/Libraries/Utilities/BackHandler', () => {
  const listeners = new Set<() => boolean>();
  return {
    __esModule: true,
    default: {
      exitApp: jest.fn(),
      addEventListener: (_: string, l: () => boolean) => {
        listeners.add(l);
        return { remove: () => listeners.delete(l) };
      },
      press: () => [...listeners].reverse().some((l) => l()),
    },
  };
});
jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));

const APP_DIR = './src/app';
const s = copy.vehicleSetup;

describe('primeiro acesso: cadastro do carro pelo catálogo', () => {
  beforeEach(() => setBundledCatalogForTests(testPack));

  it('boas-vindas → marca (busca) → modelo → ano → versão → salva e abre o Início', async () => {
    const prefs = new MemoryPreferences();
    setPreferencesForTests(prefs);
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    expect(router.getPathname()).toBe('/boas-vindas');
    await fireEvent.press(screen.getByTestId('setup-start'));

    expect(screen.getByText(s.step(1, 5))).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('setup-make-search'), 'citroen');
    expect(screen.queryByTestId('setup-make-kia')).toBeNull();
    // Sem logotipo autorizado: mostra as iniciais.
    expect(screen.getByText('CI')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('setup-make-search'), 'ki');
    await fireEvent.press(screen.getByTestId('setup-make-kia'));

    expect(screen.getByText(s.step(2, 5))).toBeTruthy();
    expect(screen.getByText('2011–2012')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('setup-model-kia-cerato'));
    await fireEvent.press(screen.getByTestId('setup-year-2011'));
    expect(screen.getByText(s.step(4, 5))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('setup-version-v-cerato-b'));

    expect(screen.getByTestId('setup-confirm')).toBeTruthy();
    // A fonte não traz as specs desta versão: "não informado", nunca um valor inventado.
    expect(screen.getAllByText(s.notInformed)).toHaveLength(3);
    expect(screen.getByTestId('setup-source')).toHaveTextContent('Pacote de teste', {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('setup-save'));

    expect(router.getPathname()).toBe('/');
    expect(prefs.get('onboarding.done')).toBe('1');
    const car = getGarage().cars[0]!;
    expect(car).toMatchObject({ make: 'Kia', model: 'Cerato', year: 2011, version: 'Versão B' });
    expect(screen.getByTestId('home-vehicle')).toHaveTextContent('Kia Cerato', { exact: false });
  });

  it('voltar do Android volta um passo, sem perder a escolha nem fechar a tela', async () => {
    setPreferencesForTests(new MemoryPreferences());
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('setup-start'));
    await fireEvent.press(screen.getByTestId('setup-make-kia'));
    await fireEvent.press(screen.getByTestId('setup-model-kia-cerato'));
    const press = async () => {
      let handled = false;
      await act(async () => {
        handled = (BackHandler as unknown as { press: () => boolean }).press();
      });
      return handled;
    };
    expect(await press()).toBe(true);
    expect(router.getPathname()).toBe('/boas-vindas');
    expect(screen.getByTestId('setup-model-kia-cerato')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('setup-not-found'));
    expect(screen.getByTestId('vehicle-model').props.value).toBe('Cerato');
    expect(await press()).toBe(true);
    expect(screen.getByTestId('setup-model-kia-cerato')).toBeTruthy();
  });

  it('não encontrei meu carro → manual com o que já foi escolhido', async () => {
    setPreferencesForTests(new MemoryPreferences());
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('setup-start'));
    await fireEvent.press(screen.getByTestId('setup-make-kia'));
    await fireEvent.press(screen.getByTestId('setup-not-found'));
    expect(screen.getByTestId('vehicle-make').props.value).toBe('Kia');
    await fireEvent.changeText(screen.getByTestId('vehicle-model'), 'Sportage');
    await fireEvent.press(screen.getByTestId('vehicle-save'));
    expect(router.getPathname()).toBe('/');
    expect(getGarage().cars[0]).toMatchObject({ make: 'Kia', model: 'Sportage' });
    expect(getGarage().cars[0]?.catalog).toBeUndefined();
  });

  it('com carro cadastrado, abre direto no último carro usado', async () => {
    setPreferencesForTests(
      new MemoryPreferences({
        garage: JSON.stringify({
          cars: [
            { id: 'a', make: 'Kia', model: 'Cerato', year: 2011 },
            { id: 'b', make: 'Fiat', model: 'Argo', year: 2020 },
          ],
          activeId: 'b',
        }),
      }),
    );
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    expect(router.getPathname()).toBe('/');
    expect(screen.getByTestId('home-vehicle')).toHaveTextContent('Fiat Argo', { exact: false });
  });

  it('trocar o modelo de um carro pelo catálogo mantém o carro (id e km)', async () => {
    setPreferencesForTests(
      new MemoryPreferences({
        'onboarding.done': '1',
        garage: JSON.stringify({
          cars: [
            { id: 'a', make: 'Kia', model: 'Cerato', year: 2011, odometerKm: 1000, odometerAt: 1 },
          ],
          activeId: 'a',
        }),
      }),
    );
    const router = await renderRouter(APP_DIR, { initialUrl: '/meu-carro' });
    expect(screen.getByTestId('vehicle-origin')).toHaveTextContent(copy.vehicle.manualEntry);
    await fireEvent.press(screen.getByTestId('vehicle-edit-catalog'));
    expect(router.getPathname()).toBe('/veiculo/editar');
    await fireEvent.press(screen.getByTestId('setup-make-kia'));
    await fireEvent.press(screen.getByTestId('setup-model-kia-cerato'));
    await fireEvent.press(screen.getByTestId('setup-year-2011'));
    await fireEvent.press(screen.getByTestId('setup-version-v-cerato-a'));
    await fireEvent.press(screen.getByTestId('setup-save'));
    expect(router.getPathname()).toBe('/meu-carro');
    expect(screen.getByTestId('vehicle-origin')).toHaveTextContent(copy.vehicle.fromCatalog);
    expect(getGarage().cars).toEqual([
      expect.objectContaining({ id: 'a', odometerKm: 1000, version: 'Versão A', engine: '1.6' }),
    ]);
  });
});
