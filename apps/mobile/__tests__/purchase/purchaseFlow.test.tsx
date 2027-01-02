import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { copy } from '@/copy/pt-BR';
import { escapeHtml } from '@/features/purchase/purchaseDocument';
import { shareReportPdf } from '@/features/purchase/sharePdf';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

jest.setTimeout(30_000);
jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));
jest.mock('@/features/purchase/sharePdf', () => ({
  shareReportPdf: jest.fn(() => Promise.resolve('PDF')),
}));

const APP_DIR = './src/app';
const DEVICE = 'OBDII (simulado)';
const p = copy.purchase;

async function advanceUntil(done: () => boolean, label = 'condição', maxMs = 60_000) {
  for (let elapsed = 0; elapsed <= maxMs; elapsed += 25) {
    if (done()) return;
    await act(async () => {
      jest.advanceTimersByTime(25);
    });
  }
  throw new Error(`${label} não atingida em ${maxMs} ms simulados`);
}
const button = (name: string) => () => screen.queryByRole('button', { name }) !== null;
const scanner = () =>
  screen.queryByRole('button', { name: DEVICE }) ??
  screen.queryByRole('button', { name: copy.connection.lastUsed(DEVICE) });

async function pressBack() {
  const buttons = screen.getAllByRole('button', { name: copy.common.back });
  await fireEvent.press(buttons[buttons.length - 1]!);
}

async function runCheckFromConnection(router: { getPathname(): string }) {
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
  await advanceUntil(() => scanner() !== null, 'scanner listado');
  await fireEvent.press(scanner()!);
  await advanceUntil(button(copy.connection.startCheck), 'scanner pronto');
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
  await advanceUntil(() => router.getPathname() === '/resultado', 'resultado depois da conexão');
}

describe('modo "Vou comprar este carro"', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' }));
    jest.mocked(shareReportPdf).mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('consulta FIPE sem criar laudo, compara e não reaproveita preço inválido', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('home-fipe'));
    expect(router.getPathname()).toBe('/fipe');
    expect(screen.getByText(p.officialFipe)).toBeTruthy();
    expect(screen.queryByTestId('purchase-screen')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('fipe-manual'), '50.000');
    await fireEvent.changeText(screen.getByTestId('fipe-asking'), '53.500');
    expect(screen.getByTestId('fipe-difference')).toHaveTextContent(/7,0% acima.*3\.500,00/);
    await fireEvent.changeText(screen.getByTestId('fipe-manual'), '0');
    expect(screen.queryByTestId('fipe-difference')).toBeNull();
    await pressBack();
    expect(router.getPathname()).toBe('/');
  });
  it('avalia documentalmente sem scanner nem veículo próprio, salva outro candidato e preserva o primeiro', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/boas-vindas' });
    await fireEvent.press(screen.getByTestId('setup-purchase'));
    expect(router.getPathname()).toBe('/comprar');
    expect(screen.getByText(p.officialTheft)).toBeTruthy();
    // Sem fornecedor de histórico, a tela não mostra uma consulta que não funciona.
    expect(screen.queryByTestId('purchase-documentary')).toBeNull();
    expect(screen.queryByTestId('purchase-generate')).toBeNull();
    expect(screen.queryByText(p.checks.BULB_CHECK.question)).toBeNull();
    await fireEvent.press(screen.getByTestId('purchase-edit'));
    await fireEvent.changeText(screen.getByTestId('purchase-nickname'), 'Candidato A');
    await fireEvent.changeText(screen.getByTestId('purchase-plate'), 'ABC1D23');
    await fireEvent.changeText(screen.getByTestId('purchase-price'), '38.000,00');
    await fireEvent.press(screen.getByTestId('purchase-car-done'));
    await fireEvent.press(screen.getByTestId('purchase-review'));
    // O laudo lembra do que falta e leva direto para lá.
    await fireEvent.press(screen.getByTestId('purchase-review-price-open'));
    await fireEvent.changeText(screen.getByTestId('fipe-manual'), '40.000');
    await pressBack();
    await fireEvent.press(screen.getByTestId('purchase-review'));
    expect(screen.getByTestId('purchase-review-price')).toHaveTextContent(/5,0% abaixo/);
    expect(screen.getByTestId('purchase-generate')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('purchase-generate'));
    await act(async () => undefined);
    const [html, text] = jest.mocked(shareReportPdf).mock.calls[0]!;
    expect(text).toContain(p.electronicNotDone);
    expect(text).not.toContain('ABC1D23');
    expect(html).not.toContain('ABC1D23');
    for (const doc of [html, text]) expect(doc).toContain(p.fipeDeclared('R$ 40.000,00'));
    await pressBack();
    await fireEvent.press(screen.getByTestId('purchase-manage'));
    await fireEvent.press(screen.getByTestId('purchase-new-candidate'));
    expect(screen.getByTestId('purchase-price').props.value).toBe('');
    await fireEvent.press(screen.getByTestId('purchase-car-done'));
    await fireEvent.press(screen.getByTestId('purchase-manage'));
    expect(screen.getByTestId('purchase-compare-card')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Candidato A' }));
    await fireEvent.press(screen.getByTestId('purchase-edit'));

    expect(screen.getByTestId('purchase-price').props.value).toBe('38.000,00');
  });

  it('início → roteiro → verificação → volta ao laudo → PDF com o achado da lâmpada', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('home-purchase'));
    expect(router.getPathname()).toBe('/comprar');
    expect(screen.getByTestId('purchase-check-status')).toHaveTextContent(p.checkNone);
    // Sem verificação, não dá para gerar o laudo.
    expect(screen.queryByTestId('purchase-review')).toBeNull();

    await fireEvent.press(screen.getByTestId('purchase-edit'));
    await fireEvent.changeText(screen.getByTestId('purchase-model'), 'Argo');
    await fireEvent.press(screen.getByTestId('purchase-car-done'));
    await fireEvent.press(screen.getByTestId('purchase-manual'));
    await fireEvent.press(screen.getByTestId('purchase-group-0'));
    expect(screen.getByText(p.checks.COLD_START.question)).toBeTruthy();
    expect(screen.queryByText(p.checks.BULB_CHECK.question)).toBeNull();
    await fireEvent.press(screen.getByTestId('purchase-next'));
    await fireEvent.press(screen.getByTestId('purchase-check-BULB_CHECK-BAD'));
    await fireEvent.press(screen.getByTestId('purchase-next'));
    await fireEvent.press(screen.getByTestId('purchase-review'));
    expect(screen.getByTestId('purchase-pending')).toHaveTextContent(
      new RegExp(p.pendingCount(12)),
    );
    await pressBack();

    await fireEvent.press(screen.getByTestId('purchase-consent'));
    await fireEvent.press(screen.getByTestId('purchase-run-check'));
    expect(router.getPathname()).toBe('/conexao');
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(button(DEVICE), 'scanner de compra listado');
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(button(copy.connection.startCheck), 'scanner de compra pronto');
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
    await advanceUntil(() => router.getPathname() === '/resultado', 'resultado de compra');

    await fireEvent.press(screen.getByTestId('result-back-to-purchase'));
    expect(router.getPathname()).toBe('/comprar');
    // O que foi preenchido antes de verificar continua lá.
    await fireEvent.press(screen.getByTestId('purchase-edit'));
    expect(screen.getByTestId('purchase-model').props.value).toBe('Argo');
    await fireEvent.press(screen.getByTestId('purchase-car-done'));
    await fireEvent.press(screen.getByTestId('purchase-review'));

    expect(screen.getByTestId('purchase-summary')).toHaveTextContent(p.summary(1, 0));
    await fireEvent.press(screen.getByTestId('purchase-evidence'));
    expect(screen.getByTestId('purchase-systems')).toBeTruthy();
    expect(screen.getByTestId('purchase-xray')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('purchase-generate'));
    await act(async () => undefined);
    expect(shareReportPdf).toHaveBeenCalledTimes(1);
    const [html, text] = jest.mocked(shareReportPdf).mock.calls[0]!;
    expect(html).toContain(escapeHtml(p.checks.BULB_CHECK.findingMilOff));
    expect(html).toContain(escapeHtml(p.simulated));
    expect(text).toContain('Argo');

    await pressBack();
    // Um "Voltar" só: o roteiro não ficou repetido na pilha.
    await pressBack();
    expect(router.getPathname()).toBe('/');

    // Verificação seguinte (do próprio carro, pelo Início) não oferece voltar ao laudo.
    await fireEvent.press(screen.getByTestId('home-end-purchase'));
    await advanceUntil(
      () => screen.queryByTestId('home-end-purchase') === null,
      'escopo de compra encerrado',
    );
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await runCheckFromConnection(router);
    expect(screen.queryByTestId('result-back-to-purchase')).toBeNull();
  });

  it('verificação do próprio carro (feita pelo Início) não entra no laudo', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('home-purchase'));
    await pressBack();
    expect(router.getPathname()).toBe('/');

    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await runCheckFromConnection(router);
    // O laudo está em andamento, mas esta verificação não foi pedida por ele.
    expect(screen.queryByTestId('result-back-to-purchase')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: copy.common.backHome }));
    await fireEvent.press(screen.getByTestId('home-purchase'));
    expect(screen.getByTestId('purchase-check-status')).toHaveTextContent(p.checkNone);
    expect(screen.queryByTestId('purchase-use-check')).toBeNull();
    expect(screen.queryByTestId('purchase-review')).toBeNull();
  });

  it('verificação pedida pelo roteiro, mas com volta pelo Início: o comprador escolhe usá-la', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('home-purchase'));
    await fireEvent.press(screen.getByTestId('purchase-consent'));
    await fireEvent.press(screen.getByTestId('purchase-run-check'));
    await runCheckFromConnection(router);
    await fireEvent.press(screen.getByRole('button', { name: copy.common.backHome }));
    await fireEvent.press(screen.getByTestId('home-purchase'));
    expect(screen.queryByTestId('purchase-review')).toBeNull();
    await fireEvent.press(screen.getByTestId('purchase-use-check'));
    await fireEvent.press(screen.getByTestId('purchase-review'));
    expect(screen.getByTestId('purchase-generate')).toBeEnabled();
  });
});
