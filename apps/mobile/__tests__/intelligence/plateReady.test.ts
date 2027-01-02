import { plateLookupReady } from '@/intelligence/client';
import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
  jest.restoreAllMocks();
});

it('só oferece a placa quando o servidor tem a chave, e pergunta sem mandar placa', async () => {
  process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED = '1';
  process.env.EXPO_PUBLIC_CARCHECK_AI_URL = 'https://servidor.exemplo';
  setPreferencesForTests(new MemoryPreferences({ 'ai.device': 'rx_teste' }));
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  const answer = (status: number) =>
    fetchMock.mockResolvedValueOnce({ ok: false, status } as Response);
  const { signal } = new AbortController();
  answer(503);
  expect(await plateLookupReady(signal)).toBe(false);
  fetchMock.mockRejectedValueOnce(new Error('sem internet'));
  expect(await plateLookupReady(signal)).toBe(false);
  answer(400);
  expect(await plateLookupReady(signal)).toBe(true);
  expect(fetchMock.mock.calls.map(([, init]) => init?.body)).toEqual(
    Array(3).fill('{"consent":false}'),
  );
});
