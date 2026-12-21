import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { copy } from '@/copy/pt-BR';
import { PurchaseHistoryCard } from '@/features/purchase/PurchaseHistoryCard';
import { parseDraft } from '@/features/purchase/purchaseDraft';
import {
  describeHistoryItem,
  historyItem,
  historyReportLines,
  parseVehicleHistory,
  type VehicleHistory,
} from '@/features/purchase/vehicleHistory';
import { ThemeProvider } from '@/design-system/theme';
import { historyLookupEnabled, lookupVehicleHistory } from '@/intelligence/client';

jest.mock('@/intelligence/client', () => ({
  historyLookupEnabled: jest.fn(),
  lookupVehicleHistory: jest.fn(),
}));

const p = copy.purchase;

const response = {
  provider: 'ZapCar',
  environment: 'test',
  queriedAt: 1_766_000_000_000,
  complete: true,
  chargedMinor: 0,
  categories: [
    { category: 'THEFT', status: 'NO_RECORD_IN_SOURCE', source: 'ZapCar', queriedAt: 1, codes: [] },
    {
      category: 'RESTRICTIONS',
      status: 'FOUND',
      source: 'ZapCar',
      queriedAt: 1,
      codes: ['FINANCEIRA', 'NOME_DO_DONO'],
    },
    { category: 'AUCTION', status: 'FOUND', source: 'ZapCar', queriedAt: 1, count: 2 },
    { category: 'ACCIDENT', status: 'NOT_INCLUDED', source: null, queriedAt: null },
  ],
};

describe('histórico por placa', () => {
  it('lê a resposta sem confiar nela e descarta códigos desconhecidos', () => {
    const history = parseVehicleHistory(response)!;
    expect(history.environment).toBe('test');
    expect(historyItem(history, 'RESTRICTIONS').codes).toEqual(['FINANCEIRA']);
    expect(historyItem(history, 'DEBTS').status).toBe('NOT_REQUESTED');
    expect(describeHistoryItem(historyItem(history, 'AUCTION'))).toBe(
      'Leilão: Consta apontamento (2 registros de leilão)',
    );
    expect(parseVehicleHistory({ ...response, environment: 'prod' })).toBeNull();
    expect(
      parseVehicleHistory({ ...response, categories: [{ category: 'X', status: 'FOUND' }] }),
    ).toBeNull();
  });

  it('o laudo marca resultado de teste como fictício e cita a fonte', () => {
    const history = parseVehicleHistory(response)!;
    const lines = historyReportLines(history, '20/12/2026');
    expect(lines[0]).toBe(p.historyTestBadge);
    expect(lines).toContain(
      'Financiamento e bloqueios: Consta apontamento (financiamento (gravame))',
    );
    expect(lines).toContain(p.historySource('ZapCar', '20/12/2026'));
    expect(historyReportLines(undefined, '')).toEqual([p.historyNotRequested]);
  });

  it('o rascunho salvo guarda o histórico validado', () => {
    const draft = parseDraft(JSON.stringify({ startedAt: 1, history: response }));
    expect(draft?.history?.categories).toHaveLength(4);
    expect(parseDraft(JSON.stringify({ startedAt: 1, history: { bad: true } }))?.history).toBe(
      null,
    );
  });
});

describe('cartão do histórico', () => {
  beforeEach(() => {
    jest.mocked(historyLookupEnabled).mockReturnValue(true);
    jest.mocked(lookupVehicleHistory).mockReset();
  });

  const renderCard = (plate: string, onResult = jest.fn(), history: VehicleHistory | null = null) =>
    render(
      <ThemeProvider>
        <PurchaseHistoryCard plate={plate} history={history} onResult={onResult} />
      </ThemeProvider>,
    );

  it('só consulta com placa válida, código e consentimento', async () => {
    jest.mocked(lookupVehicleHistory).mockResolvedValue(response);
    const onResult = jest.fn();
    await renderCard('TST0002', onResult);
    const lookup = screen.getByTestId('purchase-history-lookup');
    await fireEvent.press(lookup);
    expect(lookupVehicleHistory).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText(copy.ai.intelligence.accessCode), 'codigo');
    await fireEvent(screen.getByTestId('purchase-history-consent'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('purchase-history-lookup'));
    await waitFor(() => expect(onResult).toHaveBeenCalled());
    expect(jest.mocked(lookupVehicleHistory).mock.calls[0]!.slice(0, 2)).toEqual([
      'codigo',
      'TST0002',
    ]);
    expect(onResult.mock.calls[0][0].environment).toBe('test');
  });

  it('placa inválida pede a placa antes de consultar', async () => {
    await renderCard('12');
    expect(screen.getByText(p.historyPlateNeeded)).toBeTruthy();
  });

  it('mostra o aviso de teste no resultado salvo', async () => {
    await renderCard('TST0002', jest.fn(), parseVehicleHistory(response));
    expect(screen.getAllByText(p.historyTestBadge).length).toBeGreaterThan(0);
  });

  it('sem servidor configurado mostra só as fontes oficiais', async () => {
    jest.mocked(historyLookupEnabled).mockReturnValue(false);
    await renderCard('TST0002');
    expect(screen.getByText(p.historyDisabled)).toBeTruthy();
    expect(screen.queryByTestId('purchase-history-lookup')).toBeNull();
  });
});
