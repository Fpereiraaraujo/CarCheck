import type { DiagnosticResult } from '@carcheck/obd-core';
import { renderRouter, screen } from 'expo-router/testing-library';

import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const mockResult = {
  id: 'r1',
  origin: 'REAL',
  startedAt: 1,
  finishedAt: new Date(2026, 10, 20, 12).getTime(),
  dtcs: [{ code: 'P0301', states: ['STORED'], system: 'POWERTRAIN', ecu: null }],
  queries: [],
  assessment: { incomplete: [], severity: 'CODES' },
} as unknown as DiagnosticResult;

jest.mock('@/history/sqliteHistoryStore', () => ({
  createSqliteHistoryStore: () => ({
    list: () => Promise.resolve([{ id: 'r1', savedAt: 1, result: mockResult }]),
    add: () => Promise.resolve(),
    remove: () => Promise.resolve(),
    clear: () => Promise.resolve(),
  }),
}));

it('aviso de falha aberto depois de reiniciar o app mostra a verificação guardada', async () => {
  setPreferencesForTests(new MemoryPreferences({ 'onboarding.done': '1' }));
  await renderRouter('./src/app', { initialUrl: '/falha/P0301' });
  expect(await screen.findByTestId('fault-meaning')).toHaveTextContent(/P0301.*20\/11\/2026/);
});
