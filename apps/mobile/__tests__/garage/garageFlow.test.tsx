import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { setBundledCatalogForTests } from '@/catalog/store';
import { copy } from '@/copy/pt-BR';
import { formatDate } from '@/design-system/format';
import { getExpensesForTests } from '@/expenses/expenses';
import { getMaintenance } from '@/maintenance/maintenance';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { getGarage } from '@/vehicle/vehicle';

jest.setTimeout(30_000);
jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));

const APP_DIR = './src/app';
const m = copy.maintenance;
const g = copy.garage;
const e = copy.expenses;

const cerato = { make: 'Kia', model: 'Cerato', year: 2011, engine: '1.6' };

async function pressBack() {
  const buttons = screen.getAllByRole('button', { name: copy.common.back });
  await fireEvent.press(buttons[buttons.length - 1]!);
}

describe('garagem, manutenção e gastos (fluxo)', () => {
  beforeEach(() => {
    // Sem catálogo: o cadastro de outro carro vai direto ao manual.
    setBundledCatalogForTests({ schema: 1, id: 'empty', version: 0, sources: [], makes: [] });
    setPreferencesForTests(
      new MemoryPreferences({ 'onboarding.done': '1', vehicle: JSON.stringify(cerato) }),
    );
  });

  it('Meu carro: km com um dígito a mais pergunta uma vez antes de salvar', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/meu-carro' });
    const type = async (km: string) => {
      await fireEvent.changeText(screen.getByTestId('garage-odometer-input'), km);
      await fireEvent.press(screen.getByTestId('garage-odometer-save'));
    };
    await type('50.000');
    await type('500.000');
    expect(screen.getByTestId('odometer-question')).toBeTruthy();
    expect(screen.getByTestId('garage-odometer-value')).toHaveTextContent(/^50\.000 km/);
    await fireEvent.press(screen.getByTestId('garage-odometer-save'));
    expect(screen.getByTestId('garage-odometer-value')).toHaveTextContent(/^500\.000 km/);
    expect(screen.queryByTestId('odometer-question')).toBeNull();
  });

  it('km do painel → registra troca de óleo com valor → aparece em manutenção e em gastos', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/meu-carro' });
    expect(screen.getByTestId('garage-odometer-value')).toHaveTextContent(g.odometerNone);
    await fireEvent.changeText(screen.getByTestId('garage-odometer-input'), '50.000');
    await fireEvent.press(screen.getByTestId('garage-odometer-save'));
    expect(screen.getByTestId('garage-odometer-value')).toHaveTextContent(/^50\.000 km/);
    expect(screen.getByTestId('garage-maintenance-summary')).toHaveTextContent(
      g.maintenanceSummary(0, 0, 9),
    );

    await fireEvent.press(screen.getByTestId('garage-open-maintenance'));
    expect(router.getPathname()).toBe('/manutencao');
    expect(screen.getByTestId('maintenance-generic-warning')).toBeTruthy();
    expect(screen.queryByTestId('maintenance-need-odometer')).toBeNull();
    expect(screen.getAllByText(m.status.UNKNOWN)).toHaveLength(9);

    await fireEvent.press(screen.getByTestId('maintenance-item-OIL'));
    expect(router.getPathname()).toBe('/manutencao/OIL');
    await fireEvent.changeText(screen.getByTestId('record-date'), '31/02/2026');
    await fireEvent.press(screen.getByTestId('record-save'));
    expect(screen.getByText(m.badDate)).toBeTruthy();

    const today = formatDate(Date.now());
    await fireEvent.changeText(screen.getByTestId('record-date'), today);
    await fireEvent.changeText(screen.getByTestId('record-km'), '50000');
    await fireEvent.changeText(screen.getByTestId('record-cost'), '189,90');
    await fireEvent.press(screen.getByTestId('record-save'));
    expect(screen.getByTestId('record-notice')).toHaveTextContent(m.recordedStatus(m.status.OK));
    expect(screen.getByTestId('maintenance-item-status')).toHaveTextContent(m.status.OK, {
      exact: false,
    });
    expect(screen.getByTestId('maintenance-item-status')).toHaveTextContent(/faltam 10\.000 km/);
    expect(screen.getAllByTestId('maintenance-log')).toHaveLength(1);

    // Intervalo ajustado pelo manual: 5.000 km.
    await fireEvent.changeText(screen.getByTestId('interval-km'), '5000');
    await fireEvent.changeText(screen.getByTestId('interval-months'), '');
    await fireEvent.press(screen.getByTestId('interval-save'));
    expect(screen.getByTestId('interval-current')).toHaveTextContent(
      `${m.interval('5.000', null)} (${m.intervalCustom})`,
    );
    expect(screen.getByTestId('maintenance-item-status')).toHaveTextContent(/faltam 5\.000 km/);

    await pressBack();
    expect(router.getPathname()).toBe('/manutencao');
    expect(screen.getAllByText(m.status.UNKNOWN)).toHaveLength(8);
    await pressBack();
    expect(screen.getByTestId('garage-expenses-month')).toHaveTextContent(
      g.expensesMonth('R$ 189,90'),
    );

    await fireEvent.press(screen.getByTestId('garage-open-expenses'));
    expect(router.getPathname()).toBe('/gastos');
    expect(screen.getByTestId('expenses-total')).toHaveTextContent('R$ 189,90');
    // Na divisão por tipo e no lançamento.
    expect(screen.getAllByText(e.categories.MAINTENANCE)).toHaveLength(2);
  });

  it('abastecimento pelo formulário atualiza total, consumo e km do painel', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/gastos' });
    expect(screen.getByTestId('expenses-empty')).toBeTruthy();
    expect(screen.getByTestId('expenses-consumption')).toHaveTextContent('—');

    const addFuel = async (amount: string, km: string, liters: string) => {
      await fireEvent.press(screen.getByTestId('expenses-add'));
      expect(router.getPathname()).toBe('/gastos/novo');
      await fireEvent.press(screen.getByTestId('expense-category-FUEL'));
      await fireEvent.changeText(screen.getByTestId('expense-amount'), amount);
      await fireEvent.changeText(screen.getByTestId('expense-km'), km);
      await fireEvent.changeText(screen.getByTestId('expense-liters'), liters);
      await fireEvent.press(screen.getByTestId('expense-full-YES'));
      await fireEvent.press(screen.getByTestId('expense-save'));
      expect(router.getPathname()).toBe('/gastos');
    };

    // Sem tipo: erro, não salva.
    await fireEvent.press(screen.getByTestId('expenses-add'));
    await fireEvent.changeText(screen.getByTestId('expense-amount'), '10');
    await fireEvent.press(screen.getByTestId('expense-save'));
    expect(screen.getByTestId('expense-error')).toHaveTextContent(e.needCategory);
    await pressBack();

    await addFuel('250,00', '50000', '40');
    await addFuel('200,00', '50500', '40');
    expect(screen.getByTestId('expenses-total')).toHaveTextContent('R$ 450,00');
    expect(screen.getByTestId('expenses-consumption')).toHaveTextContent('12,5 km/l');
    expect(screen.getByTestId('expenses-cost-per-km')).toHaveTextContent('R$ 0,90');
    expect(screen.getAllByTestId('expense-item')).toHaveLength(2);
    expect(screen.getAllByText(/50\.[05]00 km · 40 L · tanque cheio$/)).toHaveLength(2);
    expect(getGarage().cars[0]?.odometerKm).toBe(50_500);

    await fireEvent.press(screen.getAllByRole('button', { name: e.remove })[0]!);
    await fireEvent.press(screen.getByTestId('confirm-yes'));
    expect(screen.getAllByTestId('expense-item')).toHaveLength(1);
  });

  it('ocultar a correia dentada: sai da lista e pode voltar', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/manutencao' });
    await fireEvent.press(screen.getByTestId('maintenance-item-TIMING_BELT'));
    await fireEvent.press(screen.getByTestId('maintenance-hide'));
    expect(screen.getByTestId('maintenance-hidden-notice')).toBeTruthy();
    await pressBack();
    expect(router.getPathname()).toBe('/manutencao');
    expect(screen.queryByTestId('maintenance-item-TIMING_BELT')).toBeNull();
    expect(screen.getAllByText(m.status.UNKNOWN)).toHaveLength(8);
    await fireEvent.press(screen.getByTestId('maintenance-hidden-TIMING_BELT'));
    await fireEvent.press(screen.getByTestId('maintenance-unhide'));
    await pressBack();
    expect(screen.getByTestId('maintenance-item-TIMING_BELT')).toBeTruthy();
  });

  it('dois carros: cada um com seus dados; remover leva manutenção e gastos dele', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/meu-carro' });
    await fireEvent.press(screen.getByTestId('car-switch-add'));
    expect(router.getPathname()).toBe('/veiculo/novo');
    // Sem catálogo instalado: vai direto ao cadastro manual.
    expect(screen.getByTestId('setup-empty-catalog')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('vehicle-make'), 'Fiat');
    await fireEvent.changeText(screen.getByTestId('vehicle-model'), 'Argo');
    await fireEvent.press(screen.getByTestId('vehicle-save'));
    expect(router.getPathname()).toBe('/meu-carro');
    expect(screen.getByRole('header', { name: 'Fiat Argo' })).toBeTruthy();
    expect(getGarage().cars).toHaveLength(2);

    const argoId = getGarage().activeId!;
    await fireEvent.changeText(screen.getByTestId('garage-odometer-input'), '1000');
    await fireEvent.press(screen.getByTestId('garage-odometer-save'));
    await fireEvent.press(screen.getByTestId('garage-open-maintenance'));
    await fireEvent.press(screen.getByTestId('maintenance-item-BATTERY'));
    await fireEvent.changeText(screen.getByTestId('record-cost'), '450');
    await fireEvent.press(screen.getByTestId('record-save'));
    await pressBack();
    await pressBack();
    expect(getMaintenance().cars[argoId]?.last.BATTERY).toBeTruthy();

    // Troca para o Cerato: os dados do Argo não aparecem nele.
    await fireEvent.press(screen.getByTestId(`car-switch-${getGarage().cars[0]!.id}`));
    expect(screen.getByRole('header', { name: 'Kia Cerato 2011' })).toBeTruthy();
    expect(screen.getByTestId('garage-expenses-month')).toHaveTextContent(
      g.expensesMonth('R$ 0,00'),
    );

    await fireEvent.press(screen.getByTestId(`car-switch-${argoId}`));
    await fireEvent.press(screen.getByTestId('vehicle-remove'));
    await fireEvent.press(screen.getByTestId('confirm-yes'));
    expect(getGarage().cars.map((c) => c.model)).toEqual(['Cerato']);
    expect(getMaintenance().cars[argoId]).toBeUndefined();
    expect(getExpensesForTests().some((x) => x.carId === argoId)).toBe(false);
    expect(screen.queryByTestId(`car-switch-${argoId}`)).toBeNull();
  });
});
