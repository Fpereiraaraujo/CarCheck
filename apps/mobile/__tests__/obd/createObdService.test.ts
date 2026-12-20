import {
  createObdService,
  createSimulatedObdService,
  isDemoAllowed,
  listDemoScenarios,
  REAL_SCANNER_ID,
} from '@/obd/createObdService';
import type { BleDriver } from '@/obd/ble/types';
import { SessionObdService } from '@/obd/SessionObdService';
import { UnavailableObdService } from '@/obd/UnavailableObdService';

describe('escolha do serviço OBD', () => {
  it('demonstração só em desenvolvimento', () => {
    expect(isDemoAllowed({ isDev: true })).toBe(true);
    expect(isDemoAllowed({ isDev: false })).toBe(false);
  });

  it('em desenvolvimento usa a sessão real do núcleo sobre o simulador, marcada DEMO/SIMULATED', () => {
    const service = createObdService({ isDev: true }, 'sem-falhas');
    expect(service).toBeInstanceOf(SessionObdService);
    expect(service.getState()).toMatchObject({ mode: 'DEMO', origin: 'SIMULATED' });
    service.dispose();
  });

  it('fora do desenvolvimento nunca usa a demonstração', () => {
    const service = createObdService({ isDev: false }, 'falha-combustao');
    expect(service).toBeInstanceOf(UnavailableObdService);
    expect(service.getState().mode).toBe('UNAVAILABLE');
    expect(listDemoScenarios({ isDev: false })).toEqual([]);
  });

  it('o simulador recusa ser criado fora do desenvolvimento', () => {
    expect(() => createSimulatedObdService({ isDev: false }, 'sem-falhas')).toThrow(
      /desenvolvimento/,
    );
  });

  it('lista os cenários do simulador em desenvolvimento', () => {
    const ids = listDemoScenarios({ isDev: true }).map((s) => s.id);
    expect(ids).toContain('sem-falhas');
    expect(ids.length).toBeGreaterThanOrEqual(20);
  });

  it('serviço indisponível nunca gera resultado, nem pedindo diagnóstico direto', () => {
    const service = createObdService({ isDev: false }, 'falha-combustao');
    service.startScan();
    expect(service.getState().connection).toEqual({
      step: 'ERROR',
      code: 'ADAPTER_NOT_VALIDATED',
      recoverable: false,
    });
    service.runDiagnostic();
    expect(service.getState().diagnostic.status).toBe('IDLE');
    expect(service.getState().lastResult).toBeNull();
  });

  describe('scanner real', () => {
    const noop = () => () => undefined;
    const withDriver = {
      loadBleDriver: () => ({ onValue: noop, onDisconnect: noop }) as unknown as BleDriver,
    };
    const withoutDriver = { loadBleDriver: () => null };

    it('produção com Bluetooth bloqueia o scanner antes de iniciar', () => {
      const service = createObdService({ isDev: false }, 'sem-falhas', withDriver);
      expect(service).toBeInstanceOf(UnavailableObdService);
      service.startScan();
      expect(service.getState()).toMatchObject({
        mode: 'UNAVAILABLE',
        origin: 'REAL',
        connection: { step: 'ERROR', code: 'ADAPTER_NOT_VALIDATED' },
      });
    });

    it('em desenvolvimento, o item "Scanner real" também é bloqueado', () => {
      const service = createObdService({ isDev: true }, REAL_SCANNER_ID, withDriver);
      service.startScan();
      expect(service.getState()).toMatchObject({
        mode: 'UNAVAILABLE',
        origin: 'REAL',
        connection: { step: 'ERROR', code: 'ADAPTER_NOT_VALIDATED' },
      });
      expect(listDemoScenarios({ isDev: true })[0]?.id).toBe(REAL_SCANNER_ID);
    });

    it('sem módulo nativo de Bluetooth, serviço indisponível (nunca simulado)', () => {
      const service = createObdService({ isDev: false }, 'sem-falhas', withoutDriver);
      expect(service).toBeInstanceOf(UnavailableObdService);
    });
  });
});
