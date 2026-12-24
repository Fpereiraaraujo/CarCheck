import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Stack } from 'expo-router';

import { copy } from '@/copy/pt-BR';
import { HistoryProvider } from '@/history/HistoryProvider';
import { MemoryHistoryStore } from '@/history/HistoryStore';
import { resetRecordingForTests } from '@/obd/liveRecording';
import { ObdProvider } from '@/obd/ObdProvider';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import { addCar } from '@/vehicle/vehicle';

// Fluxos completos (conexão, verificação, histórico) passam de 5 s em PC lento ou ocupado.
jest.setTimeout(30_000);

// Sem SQLite no Jest: o histórico usa a memória (mesma interface).
jest.mock('@/history/sqliteHistoryStore', () => ({ createSqliteHistoryStore: () => null }));

/** Relativo à pasta do app (o Jest roda a partir de apps/mobile). */
const APP_DIR = './src/app';
const DEVICE = 'OBDII (simulado)';

/**
 * Relógio falso do Jest. A sessão do núcleo encadeia promessas e timers (latência do
 * simulador, timeouts dos comandos), então o relógio avança em passos curtos, deixando as
 * promessas resolverem entre um passo e outro, até a tela esperada aparecer.
 */
async function advanceUntil(done: () => boolean, maxMs = 60_000) {
  for (let elapsed = 0; elapsed <= maxMs; elapsed += 25) {
    if (done()) return;
    await act(async () => {
      jest.advanceTimersByTime(25);
    });
  }
  throw new Error(`condição não atingida em ${maxMs} ms simulados`);
}

const visible = (text: string) => () => screen.queryByText(text) !== null;
const button = (name: string) => () => screen.queryByRole('button', { name }) !== null;

/** Toca no "Voltar" da tela do topo (as telas de baixo continuam montadas na pilha). */
async function pressBack() {
  const buttons = screen.getAllByRole('button', { name: copy.common.back });
  await fireEvent.press(buttons[buttons.length - 1]!);
}

/** Toca numa aba da barra de baixo. */
async function openTab(title: string) {
  await fireEvent.press(screen.getByTestId(`tab-${title}`));
}

async function connectAndRun(router: { getPathname(): string }) {
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
  await advanceUntil(button(DEVICE));
  await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
  await advanceUntil(button(copy.connection.startCheck));
  await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
  await advanceUntil(() => router.getPathname() === '/resultado');
}

describe('fluxo principal (demonstração)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' }));
    resetRecordingForTests();
  });
  afterEach(() => jest.useRealTimers());

  it('abre a CarCheck AI pela aba central sem inventar dados de veículo', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await openTab(copy.tabs.ai);
    expect(router.getPathname()).toBe('/ia');
    expect(screen.getByTestId('ai-screen')).toBeTruthy();
    expect(screen.getByText(copy.ai.intelligence.noCar)).toBeTruthy();
  });

  it('início → conexão → verificação → resultado, sempre com a faixa de demonstração', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    expect(screen.getByTestId('home-vehicle')).toBeTruthy();
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    expect(router.getPathname()).toBe('/conexao');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    expect(screen.getByText(copy.connection.scanning)).toBeTruthy();

    await advanceUntil(button(DEVICE));
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(visible(copy.connection.readyTitle));

    await fireEvent.press(screen.getByRole('button', { name: copy.connection.startCheck }));
    expect(router.getPathname()).toBe('/diagnostico');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByText(copy.diagnostic.keepParked)).toBeTruthy();

    await advanceUntil(() => router.getPathname() === '/resultado');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByText(copy.severity.NO_CODES_DETECTED.title)).toBeTruthy();
    expect(screen.queryByTestId(/^completeness-/)).toBeNull();
    // Resumo por sistema no topo (estilo de 21/12); a lista de leituras fica na aba Técnico.
    expect(screen.getByTestId('result-tiles')).toBeTruthy();
    expect(screen.getByTestId('system-cooling')).toBeTruthy();
    expect(screen.getByTestId('dashboard-lights')).toBeTruthy();
    expect(screen.getByTestId('system-cooling')).toHaveTextContent(/92\s*°C/);
    await fireEvent.press(screen.getByTestId('result-tab-TECH'));
    expect(screen.getByTestId('systems-status')).toBeTruthy();
    expect(screen.queryByTestId('result-tiles')).toBeNull();
    expect(screen.getAllByText('92 °C')).toHaveLength(1);

    // A verificação foi guardada no histórico, marcada como simulada.
    await fireEvent.press(screen.getByRole('button', { name: copy.common.backHome }));
    await openTab(copy.tabs.garage);
    await fireEvent.press(screen.getByTestId('garage-history'));
    expect(router.getPathname()).toBe('/historico');
    expect(screen.getByText(copy.history.simulated)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Abrir verificação de/));
    expect(router.getPathname()).toMatch(/^\/historico\//);
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByText(copy.severity.NO_CODES_DETECTED.title)).toBeTruthy();
  });

  it('código encontrado com leitura parcial mostra os dois, e o detalhe tem seção técnica', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await openTab(copy.tabs.garage);
    await fireEvent.press(screen.getByTestId('garage-settings'));
    await fireEvent.press(screen.getByRole('button', { name: copy.help.devScenarios }));
    await fireEvent.press(
      screen.getByLabelText(copy.devScenarios.choose('Código encontrado + leitura parcial')),
    );
    await pressBack();
    await pressBack();
    await openTab(copy.tabs.home);
    expect(router.getPathname()).toBe('/');
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await connectAndRun(router);

    expect(screen.getByText(copy.severity.ATTENTION.title)).toBeTruthy();
    expect(screen.getByLabelText(copy.completeness.PARTIAL.label)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('result-tab-TECH'));
    expect(
      screen.getByLabelText(`${copy.faultQueries.PENDING_DTCS}: ${copy.queryStatus.NO_DATA}`),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('result-tab-SUMMARY'));

    await fireEvent.press(screen.getByRole('button', { name: copy.result.seeDetails }));
    expect(router.getPathname()).toBe('/falha/P0301');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.queryByTestId('technical-details')).toBeNull();
    await fireEvent.press(screen.getByTestId('toggle-technical'));
    expect(screen.getByTestId('technical-details')).toBeTruthy();
  });

  it('dados ao vivo a partir da conexão pronta, com a faixa de demonstração', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(button(DEVICE));
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(button(copy.live.open));
    await fireEvent.press(screen.getByRole('button', { name: copy.live.open }));
    expect(router.getPathname()).toBe('/ao-vivo');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    await advanceUntil(() => screen.queryByTestId('live-grid') !== null);
    expect(screen.getByTestId('live-gauges')).toBeTruthy();
    expect(screen.getAllByLabelText(/^Rotação do motor: 850 rpm$/).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole('button', { name: copy.live.stop }));
    expect(screen.getByRole('button', { name: copy.live.resume })).toBeTruthy();
    // Parar congela a última leitura em vez de limpar a tela.
    expect(screen.getByTestId('live-frozen')).toBeTruthy();
    expect(screen.getAllByLabelText(/^Rotação do motor: 850 rpm$/).length).toBeGreaterThan(0);
    // Modos do guia visual: Esportivo e Avançado com os mesmos sensores (nenhum comando novo).
    await fireEvent.press(screen.getByTestId('live-modes-SPORT'));
    expect(screen.getByTestId('live-tile-THROTTLE_POS')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('live-modes-ADVANCED'));
    expect(screen.getByTestId('live-chart')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('live-row-COOLANT_TEMP'));
    await fireEvent.press(screen.getByTestId('live-categories-ELECTRIC'));
    expect(screen.queryByTestId('live-row-ENGINE_RPM')).toBeNull();
    expect(screen.getByTestId('live-row-CONTROL_MODULE_VOLTAGE')).toBeTruthy();
    // O gráfico acompanha o filtro (antes ficava num sensor fora da lista).
    expect(
      screen.getByLabelText(`${copy.sensor.details}. ${copy.live.tiles.CONTROL_MODULE_VOLTAGE}`),
    ).toBeTruthy();
    // ADR 0010: filtro Emissões com as correções de combustível; MAF não aparece (carro não tem).
    await fireEvent.press(screen.getByTestId('live-categories-EMISSIONS'));
    expect(screen.getByTestId('live-row-SHORT_FUEL_TRIM_1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('live-categories-ENGINE'));
    expect(screen.getByTestId('live-row-INTAKE_AIR_TEMP')).toBeTruthy();
    expect(screen.queryByTestId('live-row-MAF_FLOW')).toBeNull();
    // Personalizar: fixar a tensão no topo da lista (fica salvo para o carro).
    await fireEvent.press(screen.getByTestId('live-categories-ALL'));
    await fireEvent.press(screen.getByTestId('live-layout-edit'));
    await fireEvent.press(screen.getByTestId('live-pin-CONTROL_MODULE_VOLTAGE'));
    expect(screen.getByTestId('live-up-CONTROL_MODULE_VOLTAGE')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('live-layout-edit'));
    const rows = screen.getAllByTestId(/^live-row-/);
    expect(rows[0]?.props.testID).toBe('live-row-CONTROL_MODULE_VOLTAGE');
    // Trocar de carro tira os valores do anterior.
    await act(() => {
      addCar({
        make: 'Fiat',
        model: 'Uno',
        year: 2012,
        engine: '1.0',
        transmission: null,
        fuel: null,
      });
    });
    expect(screen.queryByTestId('live-frozen')).toBeNull();
  });

  it('detalhe do sensor: abre pelo ao vivo, lê enquanto aberto e mostra mín/máx/média', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(button(DEVICE));
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(button(copy.live.open));
    await fireEvent.press(screen.getByRole('button', { name: copy.live.open }));
    await advanceUntil(() => screen.queryByTestId('live-grid') !== null);
    await fireEvent.press(screen.getByTestId('live-gauges-open'));
    expect(router.getPathname()).toBe('/sensor/ENGINE_RPM');
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    // Sair da aba não desliga a leitura: o detalhe continua recebendo valores novos.
    await advanceUntil(() => screen.queryByTestId('sensor-stats') !== null);
    await advanceUntil(() => screen.queryByTestId('sensor-fresh') !== null);
    expect(screen.getByText(copy.sensor.sourceSimulated)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sensor-meaning-more'));
    expect(screen.getByText(copy.sensor.meaning.ENGINE_RPM)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sensor-window-SESSION'));
    expect(screen.getByText(copy.sensor.windowCaption.SESSION)).toBeTruthy();
    // Comparar com a temperatura: legenda com as duas unidades e escala própria de cada um.
    await fireEvent.press(screen.getByTestId('sensor-compare-COOLANT_TEMP'));
    expect(screen.getByTestId('sensor-legend')).toBeTruthy();
    expect(screen.getByText(copy.sensor.compareNote)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.live.stop }));
    expect(screen.getByTestId('sensor-old')).toBeTruthy();
    await pressBack();
    expect(router.getPathname()).toBe('/ao-vivo');
    // De volta à aba, a leitura recomeça sozinha.
    await advanceUntil(() => screen.queryByTestId('live-tile-COOLANT_TEMP') !== null);
    expect(screen.getByRole('button', { name: copy.live.stop })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('live-tile-COOLANT_TEMP'));
    expect(router.getPathname()).toBe('/sensor/COOLANT_TEMP');
  });

  it('gravar sessão no ao vivo: guarda, abre na Garagem e apaga', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(button(DEVICE));
    await fireEvent.press(screen.getByRole('button', { name: DEVICE }));
    await advanceUntil(button(copy.live.open));
    await fireEvent.press(screen.getByRole('button', { name: copy.live.open }));
    await advanceUntil(() => screen.queryByTestId('live-grid') !== null);
    await fireEvent.press(screen.getByTestId('recording-start'));
    expect(screen.getByTestId('recording-active')).toBeTruthy();
    // Uma rodada pode entregar vários sensores juntos e ultrapassar seis amostras.
    await advanceUntil(() => screen.queryByText(/^(?:[6-9]|[1-9]\d+) leituras$/) !== null);
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    await fireEvent.press(screen.getByTestId('recording-stop'));
    expect(screen.getByText(copy.recording.saved)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('recording-open'));
    expect(router.getPathname()).toMatch(/^\/sessoes\/rec-/);
    // Sessão do modo demonstração: marcada como simulada.
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByTestId('recording-sensor-ENGINE_RPM')).toBeTruthy();
    expect(screen.getByText(copy.recording.ends.USER)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('recording-remove'));
    await fireEvent.press(screen.getByRole('button', { name: copy.history.confirm }));
    await openTab(copy.tabs.live);
    await fireEvent.press(screen.getByTestId('live-recordings'));
    expect(screen.getByText(copy.recording.empty)).toBeTruthy();
  });

  it('depois de verificar, o scanner continua conectado e "Verificar de novo" começa direto', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await connectAndRun(router);
    await fireEvent.press(screen.getByRole('button', { name: copy.result.checkAgain }));
    expect(router.getPathname()).toBe('/diagnostico');
    expect(screen.queryByText(copy.diagnostic.notConnectedTitle)).toBeNull();
    await advanceUntil(() => router.getPathname() === '/resultado');
    await fireEvent.press(screen.getByRole('button', { name: copy.common.backHome }));
    // ADR 0005: a última verificação simulada aparece marcada também no Início.
    expect(screen.getByTestId('simulated-banner')).toBeTruthy();
    expect(screen.getByText(new RegExp(`^${copy.vehicleHero.simulated} · `))).toBeTruthy();
  });

  it('erro de conexão mostra mensagem com ação', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/dev-cenarios' });
    await fireEvent.press(
      screen.getByLabelText(copy.devScenarios.choose('Scanner não encontrado')),
    );
    await pressBack();
    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(visible(copy.problems.NO_DEVICE_FOUND.title));
    expect(screen.getByRole('button', { name: copy.problems.NO_DEVICE_FOUND.action })).toBeTruthy();
  });
});

/** Mesmo app, mas como num build de produção (sem __DEV__). */
function ProductionLayout() {
  return (
    <ObdProvider isDev={false}>
      <HistoryProvider store={new MemoryHistoryStore()}>
        <Stack screenOptions={{ headerShown: false }} />
      </HistoryProvider>
    </ObdProvider>
  );
}

describe('build sem demonstração (produção antes do M3)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' }));
  });
  afterEach(() => jest.useRealTimers());

  it('não mostra faixa nem resultado fictício; avisa que não há scanner', async () => {
    await renderRouter(
      { appDir: APP_DIR, overrides: { _layout: ProductionLayout } },
      { initialUrl: '/' },
    );
    expect(screen.queryByTestId('simulated-banner')).toBeNull();
    expect(screen.getByText(copy.home.lastCheckEmpty)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.home.checkCar }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.instructionsDone }));
    await fireEvent.press(screen.getByRole('button', { name: copy.connection.permissionAction }));
    await advanceUntil(visible(copy.problems.TRANSPORT_UNAVAILABLE.title));
    expect(screen.queryByText(DEVICE)).toBeNull();
  });

  it('cenários de demonstração não abrem nem por link direto', async () => {
    const router = await renderRouter(
      { appDir: APP_DIR, overrides: { _layout: ProductionLayout } },
      { initialUrl: '/dev-cenarios' },
    );
    expect(router.getPathname()).toBe('/');
    expect(screen.queryByText(copy.devScenarios.title)).toBeNull();
  });

  it('ajustes não oferecem os cenários', async () => {
    await renderRouter(
      { appDir: APP_DIR, overrides: { _layout: ProductionLayout } },
      { initialUrl: '/ajustes' },
    );
    expect(screen.queryByRole('button', { name: copy.help.devScenarios })).toBeNull();
  });
});

describe('primeira abertura', () => {
  it('mostra as boas-vindas uma vez e depois vai para o início', async () => {
    const prefs = new MemoryPreferences();
    setPreferencesForTests(prefs);
    const router = await renderRouter(APP_DIR, { initialUrl: '/' });
    expect(router.getPathname()).toBe('/boas-vindas');
    expect(screen.getByText(copy.onboarding.items[1]!.title)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.vehicleSetup.welcomeSkip }));
    expect(router.getPathname()).toBe('/');
    expect(prefs.get('onboarding.done')).toBe('1');
    expect(screen.getByTestId('home-vehicle')).toBeTruthy();
  });
});
