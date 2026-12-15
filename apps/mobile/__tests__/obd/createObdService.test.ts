import { createObdService, isDemoAllowed } from '@/obd/createObdService';
import { DemoObdService } from '@/obd/demo/DemoObdService';
import { UnavailableObdService } from '@/obd/UnavailableObdService';

describe('escolha do serviço OBD', () => {
  it('demonstração só em desenvolvimento', () => {
    expect(isDemoAllowed({ isDev: true })).toBe(true);
    expect(isDemoAllowed({ isDev: false })).toBe(false);
  });

  it('em desenvolvimento usa a demonstração, marcada como DEMO/SIMULATED', () => {
    const service = createObdService({ isDev: true }, 'no-faults');
    expect(service).toBeInstanceOf(DemoObdService);
    expect(service.getState()).toMatchObject({ mode: 'DEMO', origin: 'SIMULATED' });
    service.dispose();
  });

  it('fora do desenvolvimento nunca usa a demonstração', () => {
    const service = createObdService({ isDev: false }, 'misfire');
    expect(service).toBeInstanceOf(UnavailableObdService);
    expect(service.getState().mode).toBe('UNAVAILABLE');
  });

  it('serviço indisponível nunca gera resultado, nem pedindo diagnóstico direto', () => {
    const service = createObdService({ isDev: false }, 'misfire');
    service.startScan();
    expect(service.getState().connection).toEqual({
      step: 'ERROR',
      code: 'TRANSPORT_UNAVAILABLE',
      recoverable: false,
    });
    service.runDiagnostic();
    expect(service.getState().diagnostic.status).toBe('IDLE');
    expect(service.getState().lastResult).toBeNull();
  });
});
