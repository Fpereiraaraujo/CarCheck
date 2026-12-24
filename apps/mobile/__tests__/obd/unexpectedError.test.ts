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

it('erro inesperado na verificação libera a tela sem inventar resultado', async () => {
  const service = new SessionObdService(session, 'LIVE');
  service.runDiagnostic();
  await settle();
  expect(service.getState().diagnostic.status).toBe('IDLE');
  expect(service.getState().lastResult).toBeNull();
  service.dispose();
});
