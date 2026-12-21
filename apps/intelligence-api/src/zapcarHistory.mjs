import { createHash } from 'node:crypto';

import { normalizeHistoryCategories } from './vehicleHistory.mjs';

const BASE_URL = 'https://api.zapcarconsulta.com.br/v1';
const SOURCE = 'ZapCar';
/** Serviços que o CarCheck sabe interpretar. Histórico de proprietários fica fora (dado pessoal). */
export const ZAPCAR_SERVICES = ['roubo-furto', 'gravame', 'renajud', 'leilao'];
const RESTRICTION_SERVICES = ['gravame', 'renajud'];
const RESTRICTION_TYPES = [
  'FINANCEIRA',
  'RENAJUD',
  'JUDICIAL',
  'ADMINISTRATIVA',
  'TRIBUTARIA',
  'GUINCHO',
  'COMUNICACAO_VENDA',
  'OUTRA',
];
const DEBT_TYPES = ['IPVA', 'LICENCIAMENTO', 'DPVAT', 'MULTA', 'OUTRO'];
const PLATE = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/;

export class HistoryError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export function normalizePlate(value) {
  if (typeof value !== 'string') throw new HistoryError('INVALID');
  const plate = value.trim().toUpperCase().replace(/[\s-]/g, '');
  if (!PLATE.test(plate)) throw new HistoryError('INVALID');
  return plate;
}

const object = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : null;
const bool = (value) => (typeof value === 'boolean' ? value : null);

/** Lê só os campos normalizados que interessam. Nome, documento e fotos nunca saem daqui. */
function readResult(service, raw) {
  const r = object(raw);
  if (!r) return { service, state: 'INVALID' };
  if (r.status === 'processando') return { service, state: 'PENDING' };
  if (r.status === 'erro')
    return {
      service,
      state: r.erro_codigo === 'QUERY_NOT_FOUND' ? 'NOT_FOUND' : 'FAILED',
    };
  if (r.status !== 'concluido') return { service, state: 'INVALID' };
  const vehicle = object(r.veiculo);
  if (!vehicle || !Array.isArray(vehicle.restricoes)) return { service, state: 'INVALID' };
  const restrictions = vehicle.restricoes
    .map(object)
    .filter((item) => item && item.ativa === true && typeof item.tipo === 'string')
    .map((item) => item.tipo);
  const debts = Array.isArray(vehicle.debitos)
    ? vehicle.debitos
        .map(object)
        .filter((item) => item && DEBT_TYPES.includes(item.tipo))
        .map((item) => item.tipo)
    : [];
  const theft = object(object(r.dados)?.rouboFurto);
  const auction = object(vehicle.leilao);
  return {
    service,
    state: 'DONE',
    environment: r.ambiente === 'test' ? 'test' : 'live',
    chargedMinor:
      typeof r.valor_cobrado === 'number' && Number.isFinite(r.valor_cobrado)
        ? Math.round(r.valor_cobrado * 100)
        : 0,
    restrictions,
    debts,
    theftActive: theft ? (bool(theft.ocorrenciaAtiva) ?? bool(theft.constaOcorrencia)) : null,
    auction: auction ? bool(auction.consta) : null,
    auctionCount: auction && Number.isSafeInteger(auction.ocorrencias) ? auction.ocorrencias : null,
    accident: bool(vehicle.sinistro),
  };
}

/** Junta os serviços em categorias. "Nada consta" só quando a fonte respondeu de forma explícita. */
export function categoriesFromResults(results, queriedAt) {
  const done = results.filter((item) => item.state === 'DONE');
  const requested = (service) => results.some((item) => item.service === service);
  const doneFor = (service) => done.find((item) => item.service === service);
  const items = [];
  const base = { source: SOURCE, queriedAt };

  if (requested('roubo-furto')) {
    const r = doneFor('roubo-furto');
    const flagged = done.some((item) => item.restrictions.includes('ROUBO_FURTO'));
    items.push(
      flagged || r?.theftActive === true
        ? { category: 'THEFT', status: 'FOUND', ...base, codes: ['ROUBO_FURTO'] }
        : r && r.theftActive === false
          ? { category: 'THEFT', status: 'NO_RECORD_IN_SOURCE', ...base }
          : { category: 'THEFT', status: 'INCONCLUSIVE' },
    );
  }

  const restrictionServices = RESTRICTION_SERVICES.filter(requested);
  if (restrictionServices.length) {
    const codes = [
      ...new Set(
        done.flatMap((item) => item.restrictions.filter((t) => RESTRICTION_TYPES.includes(t))),
      ),
    ];
    const complete = restrictionServices.every((service) => doneFor(service));
    items.push(
      codes.length
        ? { category: 'RESTRICTIONS', status: 'FOUND', ...base, codes }
        : complete
          ? { category: 'RESTRICTIONS', status: 'NO_RECORD_IN_SOURCE', ...base }
          : { category: 'RESTRICTIONS', status: 'INCONCLUSIVE' },
    );
  }

  if (requested('leilao')) {
    const r = doneFor('leilao');
    items.push(
      r?.auction === true
        ? { category: 'AUCTION', status: 'FOUND', ...base, count: r.auctionCount }
        : r?.auction === false
          ? { category: 'AUCTION', status: 'NO_RECORD_IN_SOURCE', ...base }
          : { category: 'AUCTION', status: 'INCONCLUSIVE' },
    );
  }

  const accident = done.find((item) => item.accident !== null);
  if (accident)
    items.push({
      category: 'ACCIDENT',
      status: accident.accident ? 'FOUND' : 'NO_RECORD_IN_SOURCE',
      ...base,
    });

  const debts = [...new Set(done.flatMap((item) => item.debts))];
  if (debts.length)
    items.push({
      category: 'DEBTS',
      status: 'FOUND',
      ...base,
      codes: debts,
      count: done.reduce((max, item) => Math.max(max, item.debts.length), 0),
    });

  const known = new Set(items.map((item) => item.category));
  for (const category of ['THEFT', 'RESTRICTIONS', 'AUCTION', 'ACCIDENT', 'DEBTS'])
    if (!known.has(category)) items.push({ category, status: 'NOT_INCLUDED' });
  return normalizeHistoryCategories(items);
}

/**
 * Histórico por placa na ZapCar. Por padrão só aceita a chave de teste (zc_test_), que usa
 * placas fictícias e não cobra. A chave real exige autorização explícita (allowLive).
 */
export function createZapcarHistoryProvider({
  apiKey,
  allowLive = false,
  services = ZAPCAR_SERVICES,
  fetchImpl = fetch,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  pollMs = 1500,
  maxWaitMs = 20000,
} = {}) {
  if (typeof apiKey !== 'string' || !/^zc_(test|live)_[A-Za-z0-9_-]{8,200}$/.test(apiKey))
    throw new HistoryError('CONFIG');
  const environment = apiKey.startsWith('zc_test_') ? 'test' : 'live';
  if (environment === 'live' && allowLive !== true) throw new HistoryError('LIVE_NOT_AUTHORIZED');
  if (!services.length || services.some((service) => !ZAPCAR_SERVICES.includes(service)))
    throw new HistoryError('CONFIG');

  async function call(path, init) {
    let response;
    try {
      response = await fetchImpl(BASE_URL + path, {
        ...init,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...init.headers,
        },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new HistoryError('UNAVAILABLE');
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (response.ok) return data;
    const code = object(data)?.codigo;
    if (response.status === 429) throw new HistoryError('LIMIT');
    if (response.status === 402 || code === 'SALDO_INSUFICIENTE')
      throw new HistoryError('NO_BALANCE');
    if (response.status === 404 && path.startsWith('/consultas/')) return data;
    throw new HistoryError(
      response.status === 400 || response.status === 422 ? 'INVALID' : 'UNAVAILABLE',
    );
  }

  async function runService(owner, plate, service) {
    const day = new Date(now()).toISOString().slice(0, 10);
    const key = createHash('sha256').update(`${owner}|${plate}|${service}|${day}`).digest('hex');
    const created = object(
      await call('/consultas', {
        method: 'POST',
        headers: { 'Idempotency-Key': `carcheck-${key.slice(0, 40)}` },
        body: JSON.stringify({ servico: service, placa: plate }),
      }),
    );
    if (!created || typeof created.id !== 'string' || !/^[\w-]{1,100}$/.test(created.id))
      throw new HistoryError('INVALID_RESPONSE');
    if (environment === 'test' && created.ambiente !== undefined && created.ambiente !== 'test')
      throw new HistoryError('INVALID_RESPONSE');
    const deadline = now() + maxWaitMs;
    for (;;) {
      const result = readResult(service, await call(`/consultas/${created.id}`, { method: 'GET' }));
      if (result.state === 'DONE' && environment === 'test' && result.environment !== 'test')
        throw new HistoryError('INVALID_RESPONSE');
      if (result.state !== 'PENDING') return result;
      if (now() >= deadline) return { service, state: 'TIMEOUT' };
      await sleep(pollMs);
    }
  }

  return {
    environment,
    capabilities: () => ({
      available: true,
      environment,
      provider: SOURCE,
      categories: normalizeHistoryCategories([]),
    }),
    async lookup(owner, plateInput) {
      const plate = normalizePlate(plateInput);
      const settled = await Promise.allSettled(
        services.map((service) => runService(owner, plate, service)),
      );
      const fatal = settled.find(
        (item) =>
          item.status === 'rejected' &&
          item.reason instanceof HistoryError &&
          ['LIMIT', 'NO_BALANCE', 'INVALID'].includes(item.reason.code),
      );
      if (fatal) throw fatal.reason;
      const results = settled.map((item, index) =>
        item.status === 'fulfilled' ? item.value : { service: services[index], state: 'FAILED' },
      );
      if (results.every((item) => item.state === 'NOT_FOUND')) throw new HistoryError('NOT_FOUND');
      if (results.every((item) => item.state !== 'DONE')) throw new HistoryError('UNAVAILABLE');
      const queriedAt = now();
      return {
        provider: SOURCE,
        environment,
        queriedAt,
        chargedMinor: results.reduce((sum, item) => sum + (item.chargedMinor ?? 0), 0),
        complete: results.every((item) => item.state === 'DONE'),
        categories: categoriesFromResults(results, queriedAt),
      };
    },
  };
}
