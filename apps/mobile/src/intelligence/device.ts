import { preferences } from '@/preferences/preferences';

/**
 * Credencial desta instalação no servidor RaioX Motor, a mesma para IA, FIPE e histórico. O servidor
 * a cria no primeiro uso, sem nome, conta ou código digitado. Fica só no celular, fora da cópia de
 * segurança. Se o servidor não a reconhecer, o app se registra de novo sozinho.
 */
async function register(url: string, signal?: AbortSignal): Promise<string> {
  const response = await fetch(`${url}/v1/devices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) throw new Error(response.status === 429 ? 'LIMIT' : 'UNAVAILABLE');
  const { token } = (await response.json()) as { token?: unknown };
  if (typeof token !== 'string' || !token) throw new Error('UNAVAILABLE');
  preferences().set('ai.device', token);
  // Código digitado nas versões antigas: não serve mais para nada.
  preferences().remove('ai.access');
  return token;
}

export async function postAsDevice(
  url: string,
  path: string,
  body: object,
  signal?: AbortSignal,
): Promise<Response> {
  const send = (token: string) =>
    fetch(`${url}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
  const saved = preferences().get('ai.device');
  const response = await send(saved ?? (await register(url, signal)));
  // Só uma nova tentativa, e só com credencial antiga: evita ficar se registrando em círculo.
  if (response.status !== 401 || !saved) return response;
  return send(await register(url, signal));
}
