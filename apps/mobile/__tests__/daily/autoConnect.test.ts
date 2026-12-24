import {
  AutoConnectController,
  getAutoSettings,
  parseAutoSettings,
  setAutoSettings,
  settleAutoSettings,
  type AutoStatus,
} from '@/autoConnect/autoConnect';
import { createSimulatedObdService } from '@/obd/createObdService';
import type { ObdService } from '@/obd/ObdService';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

async function advanceUntil(c: AutoConnectController, done: (s: AutoStatus) => boolean) {
  for (let t = 0; t < 400_000; t += 100) {
    if (done(c.getStatus())) return;
    await jest.advanceTimersByTimeAsync(100);
  }
  throw new Error(`não chegou: ${JSON.stringify(c.getStatus())}`);
}

describe('conectar sozinho', () => {
  let service: ObdService;
  beforeEach(() => {
    jest.useFakeTimers();
    setPreferencesForTests(new MemoryPreferences());
    setAutoSettings({ enabled: true, quickCheck: true });
  });
  afterEach(() => {
    service?.dispose();
    jest.useRealTimers();
  });

  it('preferências: padrão desligado, JSON ruim volta ao padrão', () => {
    expect(parseAutoSettings(null)).toEqual({ enabled: false, quickCheck: false });
    expect(parseAutoSettings('{')).toEqual({ enabled: false, quickCheck: false });
    expect(parseAutoSettings('{"enabled":true}')).toEqual({ enabled: true, quickCheck: false });
  });

  it('instalação nova começa desligada e continua assim depois do primeiro scanner', () => {
    setPreferencesForTests(new MemoryPreferences());
    settleAutoSettings();
    expect(getAutoSettings()).toEqual({ enabled: false, quickCheck: false });
    preferences().set('scanner.last', JSON.stringify({ id: 'a', name: 'OBDII' }));
    settleAutoSettings();
    expect(getAutoSettings()).toEqual({ enabled: false, quickCheck: false });
  });

  it('quem já usava um scanner fica como estava', () => {
    setPreferencesForTests(new MemoryPreferences());
    preferences().set('scanner.last', JSON.stringify({ id: 'a', name: 'OBDII' }));
    settleAutoSettings();
    expect(getAutoSettings()).toEqual({ enabled: true, quickCheck: true });
  });

  it('sem scanner salvo não conecta a nada', () => {
    service = createSimulatedObdService({ isDev: true }, 'sem-falhas');
    const c = new AutoConnectController(service);
    c.wake();
    expect(c.getStatus().status).toBe('NO_SCANNER');
    expect(service.getState().connection.step).toBe('IDLE');
  });

  it('desligado não faz nada', () => {
    setAutoSettings({ enabled: false });
    service = createSimulatedObdService({ isDev: true }, 'sem-falhas');
    const c = new AutoConnectController(service);
    c.wake();
    expect(c.getStatus().status).toBe('OFF');
  });

  it('acha o scanner salvo, conecta e faz a checagem rápida', async () => {
    service = createSimulatedObdService({ isDev: true }, 'sem-falhas');
    // Descobre o id do aparelho simulado e salva como "último scanner".
    service.startScan();
    for (let i = 0; i < 100 && service.getState().connection.step !== 'DEVICE_FOUND'; i++)
      await jest.advanceTimersByTimeAsync(25);
    const st = service.getState().connection;
    if (st.step !== 'DEVICE_FOUND') throw new Error('sem aparelho');
    const dev = st.devices[0]!;
    preferences().set('scanner.last', JSON.stringify({ id: dev.id, name: dev.name }));
    service.cancel();
    service.dispose();

    service = createSimulatedObdService({ isDev: true }, 'falha-combustao');
    const c = new AutoConnectController(service);
    c.wake();
    expect(c.getStatus().status).toBe('SEARCHING');
    await advanceUntil(c, (s) => s.status === 'CONNECTED' && s.check !== null);
    const s = c.getStatus();
    if (s.status !== 'CONNECTED' || !s.check) throw new Error('sem checagem');
    expect(s.check.faults).toBeGreaterThan(0);
    expect(service.getState().lastResult?.id).toBe(s.check.resultId);
  });

  it('carro andando: conecta, mas deixa a checagem rápida de fora (ADR 0026)', async () => {
    service = createSimulatedObdService({ isDev: true }, 'sem-falhas');
    service.startScan();
    for (let i = 0; i < 100 && service.getState().connection.step !== 'DEVICE_FOUND'; i++)
      await jest.advanceTimersByTimeAsync(25);
    const st = service.getState().connection;
    if (st.step !== 'DEVICE_FOUND') throw new Error('sem aparelho');
    const dev = st.devices[0]!;
    preferences().set('scanner.last', JSON.stringify({ id: dev.id, name: dev.name }));
    service.cancel();
    jest.spyOn(service, 'readSpeedSample').mockResolvedValue({
      status: 'OK',
      sample: { at: 1, origin: 'SIMULATED', values: { VEHICLE_SPEED: 40 } },
    });
    const run = jest.spyOn(service, 'runDiagnostic');
    const c = new AutoConnectController(service);
    service.connect(dev.id);
    for (let i = 0; i < 400 && service.getState().connection.step !== 'READY'; i++)
      await jest.advanceTimersByTimeAsync(25);
    service.disconnect();
    await jest.advanceTimersByTimeAsync(1000);
    c.wake();
    await advanceUntil(c, (s) => s.status === 'CONNECTED');
    expect(c.getStatus()).toMatchObject({ status: 'CONNECTED', check: null, moving: true });
    expect(run).not.toHaveBeenCalled();
  });

  it('não mexe quando a pessoa já está conectando', async () => {
    preferences().set('scanner.last', JSON.stringify({ id: 'x', name: 'OBD' }));
    service = createSimulatedObdService({ isDev: true }, 'sem-falhas');
    service.startScan();
    const c = new AutoConnectController(service);
    c.wake();
    expect(c.getStatus().status).toBe('IDLE');
  });

  it('pré-compra: depois de encerrar, não volta sozinho ao carro avaliado até a pessoa pedir', async () => {
    service = createSimulatedObdService({ isDev: true }, 'sem-falhas');
    const c = new AutoConnectController(service);
    service.startScan();
    for (let i = 0; i < 400 && service.getState().connection.step !== 'DEVICE_FOUND'; i++)
      await jest.advanceTimersByTimeAsync(25);
    const st = service.getState().connection;
    if (st.step !== 'DEVICE_FOUND') throw new Error('sem aparelho');
    const dev = st.devices[0]!;
    preferences().set('scanner.last', JSON.stringify({ id: dev.id, name: dev.name }));
    service.connect(dev.id);
    for (let i = 0; i < 400 && service.getState().connection.step !== 'READY'; i++)
      await jest.advanceTimersByTimeAsync(25);
    await jest.advanceTimersByTimeAsync(100);
    expect(service.beginPurchaseInspection(1, 'purchase-1')).toBe(true);
    service.disconnect();
    await jest.advanceTimersByTimeAsync(1000);
    expect(service.getState().purchaseInspection).toBeNull();
    c.wake();
    await jest.advanceTimersByTimeAsync(5000);
    expect(c.getStatus().status).toBe('IDLE');
    expect(service.getState().connection.step).toBe('IDLE');
    c.retry();
    expect(c.getStatus().status).toBe('SEARCHING');
    await advanceUntil(c, (s) => s.status === 'CONNECTED' && s.check !== null);
  });

  it('scanner fora de alcance: tenta de novo e depois desiste', async () => {
    preferences().set('scanner.last', JSON.stringify({ id: 'x', name: 'OBD' }));
    service = createSimulatedObdService({ isDev: true }, 'sem-scanner');
    const c = new AutoConnectController(service);
    c.wake();
    await advanceUntil(c, (s) => s.status === 'WAITING' || s.status === 'NO_SCANNER');
    if (c.getStatus().status === 'NO_SCANNER') return; // cenário lista aparelhos sem o salvo
    await advanceUntil(c, (s) => s.status === 'GAVE_UP');
  });
});
