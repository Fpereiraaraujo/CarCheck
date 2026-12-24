import type { ObdSession } from '@carcheck/obd-core';

import { SessionObdService } from '@/obd/SessionObdService';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const session = {
  origin: 'REAL',
  state: () => ({ step: 'READY' }),
  subscribe: () => () => undefined,
  close: () => Promise.resolve(),
  clearTroubleCodes: () => Promise.reject(new Error('defeito')),
  runDiagnostic: () => Promise.reject(new Error('defeito')),
} as unknown as ObdSession;

const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

it('erro inesperado ao apagar nunca vira "apagado" nem trava a tela', async () => {
  const service = new SessionObdService(session, 'LIVE');
  service.clearTroubleCodes();
  expect(service.getState().clear.status).toBe('RUNNING');
  await settle();
  expect(service.getState().clear).toMatchObject({
    status: 'DONE',
    outcome: { status: 'NO_REPLY' },
  });
  service.dispose();
});

it('erro inesperado no Ao vivo encerra a leitura e a próxima ainda funciona', async () => {
  let calls = 0;
  const flaky = {
    ...session,
    readLive: () => {
      calls++;
      return Promise.reject(new Error('defeito'));
    },
  } as unknown as ObdSession;
  const service = new SessionObdService(flaky, 'LIVE');
  service.startLive();
  await settle();
  expect(service.getState().live.status).toBe('IDLE');
  service.startLive();
  await settle();
  expect(calls).toBe(2);
  service.dispose();
});

it('ouvinte com defeito não impede os outros nem a leitura', () => {
  const service = new SessionObdService(session, 'LIVE');
  const seen = jest.fn();
  service.subscribe(() => {
    throw new Error('defeito na tela');
  });
  service.subscribe(seen);
  expect(() => service.startLive()).not.toThrow();
  expect(seen).toHaveBeenCalled();
  service.dispose();
});

it('erro inesperado na verificação libera a tela sem inventar resultado', async () => {
  const service = new SessionObdService(session, 'LIVE');
  service.runDiagnostic();
  await settle();
  expect(service.getState().diagnostic.status).toBe('IDLE');
  expect(service.getState().lastResult).toBeNull();
  service.dispose();
});
