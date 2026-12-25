import { postAsDevice } from '@/intelligence/device';
import { MemoryPreferences, preferences, setPreferencesForTests } from '@/preferences/preferences';

const url = 'https://servidor.example';
const original = globalThis.fetch;
const fetchMock = jest.fn();

const reply = (status: number, data: unknown = {}) => ({
  ok: status < 300,
  status,
  json: () => Promise.resolve(data),
});
const calls = () =>
  fetchMock.mock.calls.map(([address, init]) => [
    String(address).replace(url, ''),
    (init as { headers: Record<string, string> }).headers.Authorization,
  ]);

beforeEach(() => {
  setPreferencesForTests(new MemoryPreferences({ 'ai.access': 'codigo-antigo' }));
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = original;
});

it('registra o aparelho no primeiro uso e depois reaproveita a credencial', async () => {
  fetchMock.mockResolvedValueOnce(reply(201, { token: 'rx_1' })).mockResolvedValue(reply(200));
  await postAsDevice(url, '/v1/usage', {});
  await postAsDevice(url, '/v1/usage', {});
  expect(calls()).toEqual([
    ['/v1/devices', undefined],
    ['/v1/usage', 'Bearer rx_1'],
    ['/v1/usage', 'Bearer rx_1'],
  ]);
  expect(preferences().get('ai.access')).toBeNull();
});

it('credencial que o servidor não conhece é trocada uma vez, sem perguntar nada', async () => {
  preferences().set('ai.device', 'rx_velha');
  fetchMock
    .mockResolvedValueOnce(reply(401))
    .mockResolvedValueOnce(reply(201, { token: 'rx_nova' }))
    .mockResolvedValueOnce(reply(401));
  expect((await postAsDevice(url, '/v1/usage', {})).status).toBe(401);
  expect(calls()).toEqual([
    ['/v1/usage', 'Bearer rx_velha'],
    ['/v1/devices', undefined],
    ['/v1/usage', 'Bearer rx_nova'],
  ]);
});

it('limite de cadastros vira aviso de limite e nada é guardado', async () => {
  fetchMock.mockResolvedValueOnce(reply(429));
  await expect(postAsDevice(url, '/v1/usage', {})).rejects.toThrow('LIMIT');
  expect(preferences().get('ai.device')).toBeNull();
});
