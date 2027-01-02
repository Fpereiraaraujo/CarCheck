import Constants from 'expo-constants';

import { isIphone } from '@/native/platform';
import { loadNotifications } from '@/alerts/nativeNotifications';
import { ALERT_CATEGORIES } from '@/alerts/types';
import { preferences } from '@/preferences/preferences';

/**
 * Notificações remotas pelo Firebase Cloud Messaging (ADR 0019). O app só manda ao servidor do
 * CarCheck o token deste celular, um id aleatório da instalação e as categorias ligadas: nada de
 * leitura do carro, placa, VIN ou localização. Sem Firebase no build ou sem servidor
 * configurado, tudo fica desligado e o resto do app funciona igual.
 *
 * O token muda (reinstalação, limpeza de dados, rotação do Firebase): o ouvinte de token e a
 * renovação semanal mandam o novo; ao desligar, o registro é apagado no servidor.
 */
export const REFRESH_MS = 7 * 86_400_000;
export const REQUEST_TIMEOUT_MS = 8_000;

export type PushOutcome =
  'REGISTERED' | 'UNCHANGED' | 'REMOVED' | 'NO_SERVER' | 'NO_FIREBASE' | 'NO_PERMISSION' | 'ERROR';

export interface PushRegistration {
  token: string;
  registeredAt: number;
  categories: string[];
}

export interface PushConfig {
  apiUrl: string;
  apiKey: string | null;
}

/** Endereço do backend, fixado no build (EXPO_PUBLIC_*). Só http(s), sem barra no fim. */
export function pushConfig(
  env: Record<string, string | undefined> = {
    url: process.env.EXPO_PUBLIC_CARCHECK_API_URL,
    key: process.env.EXPO_PUBLIC_CARCHECK_API_KEY,
  },
): PushConfig | null {
  const url = env.url?.trim();
  if (!url || !/^https?:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(url)) return null;
  return { apiUrl: url.replace(/\/+$/, ''), apiKey: env.key?.trim() || null };
}

export function installationId(rand: () => number = Math.random, now: number = Date.now()): string {
  const saved = preferences().get('push.installation');
  if (saved && /^[a-z0-9-]{8,64}$/.test(saved)) return saved;
  const id = `inst-${now.toString(36)}-${Math.floor(rand() * 36 ** 8).toString(36)}`;
  preferences().set('push.installation', id);
  return id;
}

export function savedRegistration(): PushRegistration | null {
  try {
    const raw = JSON.parse(preferences().get('push.registration') ?? 'null') as unknown;
    if (
      raw &&
      typeof raw === 'object' &&
      typeof (raw as PushRegistration).token === 'string' &&
      typeof (raw as PushRegistration).registeredAt === 'number'
    )
      return raw as PushRegistration;
  } catch {
    // começa do zero
  }
  return null;
}

/** Precisa renovar? Token novo, categorias diferentes ou registro velho. */
export function needsRegistration(
  saved: PushRegistration | null,
  token: string,
  categories: readonly string[],
  now: number,
): boolean {
  if (!saved || saved.token !== token) return true;
  if (saved.categories.join(',') !== categories.join(',')) return true;
  return now - saved.registeredAt >= REFRESH_MS;
}

type Fetch = typeof fetch;

async function call(
  fetcher: Fetch,
  cfg: PushConfig,
  method: 'PUT' | 'DELETE',
  id: string,
  body?: unknown,
): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetcher(`${cfg.apiUrl}/v1/devices/${encodeURIComponent(id)}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { 'X-CarCheck-Key': cfg.apiKey } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: ctrl.signal,
    });
    return res.ok || (method === 'DELETE' && res.status === 404);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export interface PushDeps {
  config: () => PushConfig | null;
  token: () => Promise<string | null | 'NO_FIREBASE' | 'NO_PERMISSION'>;
  fetcher: Fetch;
  now: () => number;
  appVersion: string;
}

/** Token FCM do aparelho, se o build tiver Firebase e a permissão estiver dada. */
export async function deviceToken(): Promise<string | 'NO_FIREBASE' | 'NO_PERMISSION'> {
  // No iPhone o token é da Apple, não do Firebase: o servidor atual não saberia usá-lo (ADR 0027).
  if (isIphone) return 'NO_FIREBASE';
  const N = loadNotifications();
  if (!N) return 'NO_FIREBASE';
  try {
    const p = await N.getPermissionsAsync();
    if (!p.granted) return 'NO_PERMISSION';
    const t = await N.getDevicePushTokenAsync();
    return typeof t.data === 'string' && t.data.length > 20 ? t.data : 'NO_FIREBASE';
  } catch {
    // Sem google-services.json no build, o Firebase não inicializa.
    return 'NO_FIREBASE';
  }
}

/**
 * Deixa o servidor igual à vontade da pessoa: registra/atualiza com `enabled`, apaga sem.
 * Falha de rede não apaga nada localmente: tenta de novo na próxima abertura.
 */
export async function syncPush(
  enabled: boolean,
  deps: PushDeps,
  knownToken?: string,
): Promise<PushOutcome> {
  const cfg = deps.config();
  if (!cfg) return 'NO_SERVER';
  const id = installationId();
  const saved = savedRegistration();
  if (!enabled) {
    if (!saved) return 'UNCHANGED';
    const ok = await call(deps.fetcher, cfg, 'DELETE', id);
    if (!ok) return 'ERROR';
    preferences().remove('push.registration');
    return 'REMOVED';
  }
  const token = knownToken ?? (await deps.token());
  if (token === null || token === 'NO_FIREBASE') return 'NO_FIREBASE';
  if (token === 'NO_PERMISSION') return 'NO_PERMISSION';
  const categories = ALERT_CATEGORIES.filter((c) => c === 'service');
  const now = deps.now();
  if (!needsRegistration(saved, token, categories, now)) return 'UNCHANGED';
  const ok = await call(deps.fetcher, cfg, 'PUT', id, {
    token,
    platform: 'android',
    appVersion: deps.appVersion,
    categories,
  });
  if (!ok) return 'ERROR';
  preferences().set(
    'push.registration',
    JSON.stringify({ token, registeredAt: now, categories } satisfies PushRegistration),
  );
  return 'REGISTERED';
}

export const appPushDeps: PushDeps = {
  config: () => pushConfig(),
  token: deviceToken,
  fetcher: (...args) => fetch(...args),
  now: () => Date.now(),
  appVersion: Constants.expoConfig?.version ?? '?',
};
