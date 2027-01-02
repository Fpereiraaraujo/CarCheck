import type { ChatTurn } from './chat';
import type { Intent, VehicleContext } from './context';
import { postAsDevice } from './device';

export interface AiAnswer {
  summary: string;
  findings: string[];
  evidence: string[];
  possibleCauses: string[];
  recommendedChecks: string[];
  missingData: string[];
  limitations: string[];
  /** Perguntas que a pessoa pode fazer em seguida (servidor antigo não manda). */
  followUps: string[];
  requestId: string;
  generatedAt: number;
  model: string;
  promptVersion: string;
}

export function verifiedGatewayUrl(
  configuredUrl: string | undefined,
  isDev: boolean,
  adbPilot: boolean,
): string | null {
  const value = configuredUrl?.replace(/\/$/, '');
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol === 'https:' ||
      (adbPilot && value === 'http://127.0.0.1:4317') ||
      (isDev &&
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname))
    )
      return value;
  } catch {
    return null;
  }
  return null;
}

export function gatewayUrl(): string | null {
  return verifiedGatewayUrl(
    process.env.EXPO_PUBLIC_CARCHECK_AI_URL,
    __DEV__,
    process.env.EXPO_PUBLIC_CARCHECK_AI_ADB_PILOT === '1',
  );
}

async function post(
  url: string,
  path: string,
  body: object,
  signal?: AbortSignal,
): Promise<unknown> {
  const response = await postAsDevice(url, path, body, signal);
  if (!response.ok)
    throw new Error(
      response.status === 429 ? 'LIMIT' : response.status === 400 ? 'INVALID' : 'UNAVAILABLE',
    );
  return response.json();
}

export async function askIntelligence(
  url: string,
  carId: string,
  intent: Intent,
  question: string,
  context: VehicleContext,
  history: readonly ChatTurn[],
  signal: AbortSignal,
): Promise<AiAnswer> {
  const registration = (await post(url, '/v1/vehicles', { localId: carId }, signal)) as {
    id?: unknown;
  };
  if (typeof registration.id !== 'string') throw new Error('UNAVAILABLE');
  const result = (await post(
    url,
    '/v1/analyze',
    { vehicleId: registration.id, intent, question, context, history, consent: true },
    signal,
  )) as Omit<AiAnswer, 'followUps'> & { followUps?: unknown };
  const fields = [
    'findings',
    'evidence',
    'possibleCauses',
    'recommendedChecks',
    'missingData',
    'limitations',
  ] as const;
  if (
    !result ||
    typeof result.summary !== 'string' ||
    typeof result.requestId !== 'string' ||
    !Number.isFinite(result.generatedAt) ||
    typeof result.model !== 'string' ||
    typeof result.promptVersion !== 'string' ||
    fields.some((k) => !Array.isArray(result[k]) || result[k].some((v) => typeof v !== 'string'))
  )
    throw new Error('UNAVAILABLE');
  const followUps = Array.isArray(result.followUps)
    ? result.followUps.filter((v): v is string => typeof v === 'string').slice(0, 3)
    : [];
  return { ...result, followUps };
}

export async function sendFeedback(
  url: string,
  requestId: string,
  helpful: boolean,
): Promise<void> {
  await post(url, '/v1/feedback', { requestId, helpful });
}

export type ReportReason = 'OFFENSIVE' | 'DANGEROUS' | 'OTHER';

/** Denúncia de uma resposta, sem sair do app (exigência da Google Play, ADR 0032). */
export async function reportAnswer(
  url: string,
  requestId: string,
  reason: ReportReason,
  answer: string,
): Promise<void> {
  await post(url, '/v1/report', { requestId, reason, answer: answer.slice(0, 2000) });
}

export type MarketPriceRequest =
  | { action: 'references' }
  | { action: 'brands'; reference: string }
  | { action: 'models'; reference: string; brandId: string }
  | { action: 'years'; reference: string; brandId: string; modelId: string }
  | { action: 'code-years'; reference: string; fipeCode: string }
  | { action: 'code'; reference: string; fipeCode: string; yearId: string }
  | { action: 'selection'; reference: string; brandId: string; modelId: string; yearId: string };

/** Porta interna do servidor CarCheck. Nunca usa credencial ou endereço do provedor no app. */
export function queryMarketPrices(
  request: MarketPriceRequest,
  signal: AbortSignal,
): Promise<unknown> {
  const url = gatewayUrl();
  if (!url || process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED !== '1') throw new Error('UNAVAILABLE');
  return post(url, '/v1/market-prices', request, signal);
}

let plateReady = false;

/** A primeira versão pública sai sem placa: cada consulta tem custo (ADR 0031, 02/01/2027). */
const plateInThisBuild = () =>
  process.env.EXPO_PUBLIC_CARCHECK_FIPE_ENABLED === '1' &&
  process.env.EXPO_PUBLIC_CARCHECK_STORE !== '1';

/**
 * O servidor tem fornecedor de placa? Pergunta sem placa e sem autorização: ele recusa antes de
 * gastar uma consulta, e só diz "desligado" quando falta a chave. Assim o botão aparece sozinho
 * no dia em que a chave entrar, sem app novo.
 */
export async function plateLookupReady(signal: AbortSignal): Promise<boolean> {
  const url = gatewayUrl();
  if (!url || !plateInThisBuild()) return false;
  if (plateReady) return true;
  try {
    const response = await postAsDevice(url, '/v1/plate-fipe', { consent: false }, signal);
    plateReady = response.status === 400;
  } catch {
    return false;
  }
  return plateReady;
}

/**
 * Versões FIPE de uma placa (ADR 0031). A chave do fornecedor fica no servidor; a placa vai só no
 * corpo do pedido e não é guardada nem no app nem no servidor.
 */
export async function lookupPlateFipe(plate: string, signal: AbortSignal): Promise<unknown> {
  const url = gatewayUrl();
  if (!url || !plateInThisBuild()) throw new Error('UNAVAILABLE');
  const response = await postAsDevice(url, '/v1/plate-fipe', { plate, consent: true }, signal);
  if (response.ok) return response.json();
  const reasons: Record<number, string> = {
    400: 'PLATE_INVALID',
    402: 'PLATE_LIMIT',
    404: 'PLATE_NOT_FOUND',
    429: 'PLATE_LIMIT',
  };
  throw new Error(reasons[response.status] ?? 'PLATE_UNAVAILABLE');
}

export function historyLookupEnabled(): boolean {
  return process.env.EXPO_PUBLIC_CARCHECK_HISTORY_ENABLED === '1' && !!gatewayUrl();
}

/**
 * Histórico por placa via servidor CarCheck (ADR 0022). A chave do fornecedor fica no servidor;
 * o app só manda a placa, com o consentimento dado na tela.
 */
export async function lookupVehicleHistory(plate: string, signal: AbortSignal): Promise<unknown> {
  const url = gatewayUrl();
  if (!url || !historyLookupEnabled()) throw new Error('UNAVAILABLE');
  const response = await postAsDevice(
    url,
    '/v1/vehicle-history/lookup',
    { plate, consent: true },
    signal,
  );
  if (response.ok) return response.json();
  throw new Error(
    response.status === 429
      ? 'LIMIT'
      : response.status === 404
        ? 'NOT_FOUND'
        : response.status === 402
          ? 'NO_BALANCE'
          : 'UNAVAILABLE',
  );
}
