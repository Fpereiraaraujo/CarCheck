import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { FipeFinder } from '@/features/purchase/PurchaseFipeCard';
import type { KnownCar } from '@/features/purchase/fipeCar';
import {
  lookupPlateFipe,
  plateLookupReady,
  queryMarketPrices,
  type MarketPriceRequest,
} from '@/intelligence/client';

jest.mock('@/intelligence/client', () => ({
  gatewayUrl: () => 'http://127.0.0.1:4317',
  queryMarketPrices: jest.fn(),
  lookupPlateFipe: jest.fn(),
  plateLookupReady: jest.fn(),
}));

const query = jest.mocked(queryMarketPrices);
const lookup = jest.mocked(lookupPlateFipe);
const previous = process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED;

const answers = (request: MarketPriceRequest): unknown => {
  switch (request.action) {
    case 'references':
      return [
        { code: '340', name: 'dezembro de 2026' },
        { code: '339', name: 'novembro de 2026' },
      ];
    case 'brands':
      return [{ code: '29', name: 'Kia Motors' }];
    case 'models':
      return [{ code: '5000', name: 'CERATO 1.6 16V Aut.' }];
    case 'years':
      return [
        { code: '32000-1', name: '32000 Gasolina' },
        { code: '2011-1', name: '2011 Gasolina' },
      ];
    case 'code-years':
      return [
        { code: '2012-1', name: '2012 Gasolina' },
        { code: '2011-1', name: '2011 Gasolina' },
      ];
    case 'code':
    case 'selection':
      return {
        provider: 'PARALLELUM',
        fipeCode: '018067-1',
        yearId: '2011-1',
        modelYear: 2011,
        fuel: 'Gasolina',
        description: 'Kia Motors CERATO 1.6 16V Aut.',
        referenceId: '340',
        referenceMonth: 'dezembro de 2026',
        valueMinor: 3512300,
        retrievedAt: 1_798_140_000_000,
        currency: 'BRL',
      };
  }
};

const found = jest.fn();
const show = (car: KnownCar | null = null, mustMatch = false) =>
  render(
    <ThemeProvider>
      <FipeFinder car={car} mustMatch={mustMatch} onFound={found} />
    </ThemeProvider>,
  );
const value = (replace = false) =>
  waitFor(() =>
    expect(found).toHaveBeenCalledWith(
      expect.objectContaining({ reference: expect.objectContaining({ valueMinor: 3512300 }) }),
      replace,
    ),
  );

beforeEach(() => {
  process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED = '1';
  found.mockReset();
  query.mockReset();
  lookup.mockReset();
  jest.mocked(plateLookupReady).mockResolvedValue(true);
  query.mockImplementation((request) => Promise.resolve(answers(request)));
});
afterAll(() => {
  if (previous === undefined) delete process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED;
  else process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED = previous;
});

describe('FIPE pela placa', () => {
  const car = (codes: string[]) => ({
    description: 'KIA CERATO EX3 1.6',
    modelYear: 2011,
    fuel: 'GASOLINA',
    versions: codes.map((fipeCode) => ({ fipeCode, name: `CERATO ${fipeCode}` })),
  });
  const type = async (plate: string) => {
    await show();
    await fireEvent.changeText(await screen.findByTestId('fipe-plate'), plate);
  };

  it('uma versão só: a placa leva direto ao valor da tabela', async () => {
    lookup.mockResolvedValue(car(['018067-1']));
    await type('abc-1d23');
    await fireEvent.press(screen.getByTestId('fipe-plate-search'));
    await value();
    expect(lookup).toHaveBeenCalledWith('ABC1D23', expect.anything());
    // A placa vai só na busca: a tabela recebe o código da versão.
    expect(JSON.stringify(query.mock.calls)).not.toContain('ABC1D23');
  });

  it('mais de uma versão: a pessoa escolhe antes de ver um valor', async () => {
    lookup.mockResolvedValue(car(['018067-1', '018068-0']));
    await type('ABC1D23');
    await fireEvent.press(screen.getByTestId('fipe-plate-search'));
    expect(await screen.findByText(copy.purchase.fipePlatePick)).toBeTruthy();
    expect(query).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('fipe-plate-version-018067-1'));
    await value();
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('sem versão, não achada ou sem consultas: diz o que fazer e não mostra valor', async () => {
    const e = copy.purchase.fipePlateErrors;
    await type('ABC1D23');
    lookup.mockResolvedValue(car([]));
    await fireEvent.press(screen.getByTestId('fipe-plate-search'));
    expect(await screen.findByText(e.PLATE_NO_VERSION)).toBeTruthy();
    lookup.mockRejectedValue(new Error('PLATE_NOT_FOUND'));
    await fireEvent.press(screen.getByTestId('fipe-plate-search'));
    expect(await screen.findByText(e.PLATE_NOT_FOUND)).toBeTruthy();
    lookup.mockRejectedValue(new Error('PLATE_LIMIT'));
    await fireEvent.press(screen.getByTestId('fipe-plate-search'));
    expect(await screen.findByText(e.PLATE_LIMIT)).toBeTruthy();
    expect(screen.getByTestId('fipe-search')).toBeEnabled();
  });

  it('servidor sem fornecedor de placa: o botão não aparece e sobra a busca por marca', async () => {
    jest.mocked(plateLookupReady).mockResolvedValue(false);
    await show();
    expect(screen.queryByTestId('fipe-plate')).toBeNull();
    expect(screen.getByTestId('fipe-search')).toBeEnabled();
  });

  it('placa incompleta não sai do celular', async () => {
    await type('ABC12');
    expect(screen.getByTestId('fipe-plate-search')).toBeDisabled();
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe('consulta FIPE', () => {
  it('usa a tabela mais nova, chega ao valor sem pedir código', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('fipe-search'));
    await fireEvent.press(await screen.findByTestId('fipe-brands-29'));
    await fireEvent.press(await screen.findByTestId('fipe-models-5000'));
    expect(await screen.findByText('Zero km Gasolina')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('fipe-years-2011-1'));
    await value();
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'selection', reference: '340', yearId: '2011-1' }),
      expect.anything(),
    );
  });

  it('abre na lista do carro conhecido e não pergunta o ano de novo', async () => {
    await show({ make: 'Kia', model: 'Cerato', year: 2011 });
    await fireEvent.press(screen.getByTestId('fipe-known-car'));
    await fireEvent.press(await screen.findByTestId('fipe-models-5000'));
    await value();
    expect(screen.queryByTestId('fipe-brands')).toBeNull();
  });

  it('no laudo, valor de outro carro só entra com a confirmação', async () => {
    await show({ make: 'Fiat', model: 'Argo', year: 2011 }, true);
    await fireEvent.press(screen.getByTestId('fipe-search'));
    await fireEvent.press(await screen.findByTestId('fipe-brands-29'));
    await fireEvent.press(await screen.findByTestId('fipe-models-5000'));
    await fireEvent.press(await screen.findByTestId('fipe-years-2011-1'));
    expect(await screen.findByText(copy.purchase.fipeOtherCar)).toBeTruthy();
    expect(found).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('fipe-use-other'));
    await value(true);
  });

  it('volta um passo sem perder a marca', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('fipe-search'));
    await fireEvent.press(await screen.findByTestId('fipe-brands-29'));
    await fireEvent.press(await screen.findByTestId('fipe-models-5000'));
    await screen.findByTestId('fipe-years-2011-1');
    await fireEvent.press(screen.getByTestId('fipe-back'));
    expect(await screen.findByTestId('fipe-models-5000')).toBeTruthy();
  });

  it('servidor fora do ar avisa e deixa tentar de novo', async () => {
    query.mockRejectedValue(new Error('UNAVAILABLE'));
    await show();
    await fireEvent.press(screen.getByTestId('fipe-search'));
    expect(await screen.findByText(copy.purchase.fipeError)).toBeTruthy();
    expect(screen.getByTestId('fipe-search')).toBeEnabled();
  });
});
