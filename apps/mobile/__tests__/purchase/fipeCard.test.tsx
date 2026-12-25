import { fireEvent, render, screen } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { ThemeProvider } from '@/design-system/theme';
import { PurchaseFipeCard } from '@/features/purchase/PurchaseFipeCard';
import { lookupPlateFipe, queryMarketPrices, type MarketPriceRequest } from '@/intelligence/client';

jest.mock('@/intelligence/client', () => ({
  gatewayUrl: () => 'http://127.0.0.1:4317',
  queryMarketPrices: jest.fn(),
  lookupPlateFipe: jest.fn(),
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

const show = () =>
  render(
    <ThemeProvider>
      <PurchaseFipeCard price={null} year={null} binding={null} />
    </ThemeProvider>,
  );

beforeEach(() => {
  process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED = '1';
  query.mockReset();
  lookup.mockReset();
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
    await fireEvent.changeText(screen.getByTestId('fipe-plate'), plate);
  };

  it('uma versão só: a placa leva direto ao valor da tabela', async () => {
    lookup.mockResolvedValue(car(['018067-1']));
    await type('abc-1d23');
    await fireEvent.press(screen.getByTestId('fipe-plate-search'));
    expect(await screen.findByText('R$ 35.123,00')).toBeTruthy();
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
    expect(await screen.findByText('R$ 35.123,00')).toBeTruthy();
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
    expect(await screen.findByText('R$ 35.123,00')).toBeTruthy();
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'selection', reference: '340', yearId: '2011-1' }),
      expect.anything(),
    );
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
