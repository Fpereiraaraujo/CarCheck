import type { ObdService } from '@/obd/ObdService';
import { acquireLive } from '@/obd/useLiveWhileFocused';

const fakeService = () => {
  const calls: string[] = [];
  let running = false;
  const service = {
    // Como o serviço de verdade: pedir de novo com o Ao vivo já lendo não muda nada.
    startLive: () => {
      if (!running) calls.push('start');
      running = true;
    },
    stopLive: () => {
      running = false;
      calls.push('stop');
    },
  } as unknown as ObdService;
  return { service, calls };
};

describe('leitura ao vivo compartilhada entre telas em foco', () => {
  it('tela nova em foco antes da saída da outra: a leitura não para', () => {
    const { service, calls } = fakeService();
    const releaseTab = acquireLive(service);
    const releaseDetail = acquireLive(service);
    releaseTab();
    expect(calls).toEqual(['start']);
    releaseDetail();
    expect(calls).toEqual(['start', 'stop']);
  });

  it('leitura parada por outra tela volta quando a nova pede', () => {
    const { service, calls } = fakeService();
    acquireLive(service);
    service.stopLive(); // ex.: teste de bateria usou o scanner
    acquireLive(service);
    expect(calls).toEqual(['start', 'stop', 'start']);
  });

  it('saída antes do foco: para e recomeça; liberar duas vezes não conta duas', () => {
    const { service, calls } = fakeService();
    const release = acquireLive(service);
    release();
    release();
    const again = acquireLive(service);
    expect(calls).toEqual(['start', 'stop', 'start']);
    again();
    expect(calls).toEqual(['start', 'stop', 'start', 'stop']);
  });
});
