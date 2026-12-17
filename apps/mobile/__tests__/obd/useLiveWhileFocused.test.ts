import type { ObdService } from '@/obd/ObdService';
import { acquireLive } from '@/obd/useLiveWhileFocused';

const fakeService = () => {
  const calls: string[] = [];
  const service = {
    startLive: () => calls.push('start'),
    stopLive: () => calls.push('stop'),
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
