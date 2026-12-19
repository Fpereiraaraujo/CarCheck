import { MemoryPreferences, setPreferencesForTests } from '@/preferences/preferences';
import {
  needsRegistration,
  pushConfig,
  REFRESH_MS,
  savedRegistration,
  syncPush,
  type PushDeps,
} from '@/notifications/push';

function deps(over: Partial<PushDeps> = {}) {
  const calls: { url: string; method: string; body: unknown }[] = [];
  const d: PushDeps = {
    config: () => ({ apiUrl: 'http://192.168.0.10:8080', apiKey: 'k' }),
    token: () => Promise.resolve('fcm-token-abcdefghijklmnopqrstuvwxyz'),
    fetcher: ((url: string, init: RequestInit) => {
      calls.push({
        url,
        method: init.method ?? 'GET',
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      });
      return Promise.resolve({ ok: true, status: 200 } as Response);
    }) as typeof fetch,
    now: () => 1_000,
    appVersion: 'test',
    ...over,
  };
  return { d, calls };
}

beforeEach(() => setPreferencesForTests(new MemoryPreferences()));

describe('registro do token FCM', () => {
  it('sem servidor configurado não faz nada', async () => {
    const { d, calls } = deps({ config: () => null });
    expect(await syncPush(true, d)).toBe('NO_SERVER');
    expect(calls).toHaveLength(0);
  });

  it('registra uma vez, sem telemetria, e não repete sem mudança', async () => {
    const { d, calls } = deps();
    expect(await syncPush(true, d)).toBe('REGISTERED');
    expect(calls[0]?.method).toBe('PUT');
    expect(calls[0]?.url).toMatch(/^http:\/\/192\.168\.0\.10:8080\/v1\/devices\/inst-/);
    expect(Object.keys(calls[0]?.body as object).sort()).toEqual(
      ['appVersion', 'categories', 'platform', 'token'].sort(),
    );
    expect(await syncPush(true, d)).toBe('UNCHANGED');
    expect(calls).toHaveLength(1);
  });

  it('token novo atualiza; desligar apaga no servidor', async () => {
    const { d, calls } = deps();
    await syncPush(true, d);
    expect(await syncPush(true, d, 'outro-token-abcdefghijklmnopqrstuvwxyz')).toBe('REGISTERED');
    expect(await syncPush(false, d)).toBe('REMOVED');
    expect(calls.map((c) => c.method)).toEqual(['PUT', 'PUT', 'DELETE']);
    expect(savedRegistration()).toBeNull();
  });

  it('sem internet não perde o estado e tenta de novo depois', async () => {
    const { d } = deps({ fetcher: (() => Promise.reject(new Error('offline'))) as typeof fetch });
    expect(await syncPush(true, d)).toBe('ERROR');
    expect(savedRegistration()).toBeNull();
  });

  it('sem Firebase no build ou sem permissão, avisa sem chamar o servidor', async () => {
    expect(await syncPush(true, deps({ token: () => Promise.resolve('NO_FIREBASE') }).d)).toBe(
      'NO_FIREBASE',
    );
    expect(await syncPush(true, deps({ token: () => Promise.resolve('NO_PERMISSION') }).d)).toBe(
      'NO_PERMISSION',
    );
  });

  it('renova o registro semanalmente', () => {
    const saved = { token: 't', registeredAt: 0, categories: ['service'] };
    expect(needsRegistration(saved, 't', ['service'], REFRESH_MS - 1)).toBe(false);
    expect(needsRegistration(saved, 't', ['service'], REFRESH_MS)).toBe(true);
  });

  it('aceita só endereço http(s) do servidor', () => {
    expect(pushConfig({ url: 'http://10.0.2.2:8080/' })?.apiUrl).toBe('http://10.0.2.2:8080');
    expect(pushConfig({ url: 'ftp://x' })).toBeNull();
    expect(pushConfig({})).toBeNull();
  });
});
