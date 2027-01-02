import { createHash } from 'node:crypto';

import { normalizeHistoryCategories } from './vehicleHistory.mjs';

const BASE_URL = 'https://api.zapcarconsulta.com.br/v1';
const SOURCE = 'ZapCar';
/**
 * Serviços que o CarCheck sabe interpretar. Histórico de proprietários fica fora (dado pessoal).
 * Formatos conferidos no sandbox em 21/12/2026: só `consulta`, `gravame` e `renajud` trazem o
 * bloco normalizado `veiculo`; `roubo-furto`, `leilao` e `historico-km` vêm só em `dados`.
 */
export const ZAPCAR_SERVICES = [
  'consulta',
  'roubo-furto',
  'leilao',
  'historico-km',
  'gravame',
  'renajud',
];
/** Pacote padrão: preço de tabela em 21/12/2026 = R$ 5,80 + 5,81 + 25,32 + 2,90. */
export const DEFAULT_SERVICES = ['consulta', 'roubo-furto', 'leilao', 'historico-km'];
const RESTRICTION_SERVICES = ['consulta', 'gravame', 'renajud'];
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
/** Só "nada consta" de restrição quando a fonte listou essas duas como inativas. */
const REQUIRED_RESTRICTIONS = ['FINANCEIRA', 'RENAJUD'];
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

/** Lê só os campos que interessam. Nome, documento, boletim, lote e fotos nunca saem daqui. */
export function readResult(service, raw) {
  const r = object(raw);
  if (!r) return { service, state: 'INVALID' };
  if (r.status === 'processando') return { service, state: 'PENDING' };
  if (r.status === 'erro')
    return { service, state: r.erro_codigo === 'QUERY_NOT_FOUND' ? 'NOT_FOUND' : 'FAILED' };
  if (r.status !== 'concluido') return { service, state: 'INVALID' };
  const base = {
    service,
    state: 'DONE',
    environment: r.ambiente === 'test' ? 'test' : 'live',
    chargedMinor:
      typeof r.valor_cobrado === 'number' && Number.isFinite(r.valor_cobrado)
        ? Math.round(r.valor_cobrado * 100)
        : 0,
  };
  const dados = object(r.dados);
  if (RESTRICTION_SERVICES.includes(service)) {
    const vehicle = object(r.veiculo);
    if (!vehicle || !Array.isArray(vehicle.restricoes)) return { service, state: 'INVALID' };
    const entries = vehicle.restricoes
      .map(object)
      .filter((item) => item && typeof item.tipo === 'string' && typeof item.ativa === 'boolean');
    return {
      ...base,
      restrictions: entries.filter((item) => item.ativa).map((item) => item.tipo),
      listed: entries.map((item) => item.tipo),
      debts: Array.isArray(vehicle.debitos)
        ? vehicle.debitos
            .map(object)
            .filter((item) => item && DEBT_TYPES.includes(item.tipo))
            .map((item) => item.tipo)
        : [],
    };
  }
  if (service === 'roubo-furto') {
    const theft = object(dados?.rouboFurto);
    return {
      ...base,
      theftAny: bool(theft?.constaOcorrencia),
      theftActive: bool(theft?.ocorrenciaAtiva),
    };
  }
  if (service === 'leilao') {
    const auction = object(dados?.leilao);
    return {
      ...base,
      auctionBase: bool(auction?.baseDisponivel),
      auctionCount: Array.isArray(auction?.ocorrencias) ? auction.ocorrencias.length : null,
    };
  }
  if (service === 'historico-km') {
    const km = object(dados?.historicoKm);
    return {
      ...base,
      kmReadings: Array.isArray(km?.registros) ? km.registros.length : null,
      kmInconsistent: bool(km?.inconsistente),
    };
  }
  return { service, state: 'INVALID' };
}

/** Junta os serviços em categorias. "Nada consta" só quando a fonte respondeu de forma explícita. */
export function categoriesFromResults(results, queriedAt) {
  const done = results.filter((item) => item.state === 'DONE');
  const requested = (service) => results.some((item) => item.service === service);
  const doneFor = (service) => done.find((item) => item.service === service);
  const items = [];
  const base = { source: SOURCE, queriedAt };
  const restrictionResults = done.filter((item) => RESTRICTION_SERVICES.includes(item.service));

  const theftFlag = restrictionResults.some((item) => item.restrictions.includes('ROUBO_FURTO'));
  if (requested('roubo-furto') || theftFlag) {
    const r = doneFor('roubo-furto');
    items.push(
      theftFlag || r?.theftActive === true
        ? { category: 'THEFT', status: 'FOUND', ...base, codes: ['ROUBO_FURTO'] }
        : r?.theftAny === true
          ? // Ocorrência encerrada (recuperado ou devolvido): ainda é apontamento para o comprador.
            { category: 'THEFT', status: 'FOUND', ...base, codes: ['ROUBO_FURTO_ENCERRADO'] }
          : r?.theftAny === false
            ? { category: 'THEFT', status: 'NO_RECORD_IN_SOURCE', ...base }
            : { category: 'THEFT', status: 'INCONCLUSIVE' },
    );
  }

  if (RESTRICTION_SERVICES.some(requested)) {
    const codes = [
      ...new Set(
        restrictionResults.flatMap((item) =>
          item.restrictions.filter((type) => RESTRICTION_TYPES.includes(type)),
        ),
      ),
    ];
    const listed = new Set(restrictionResults.flatMap((item) => item.listed));
    const complete =
      RESTRICTION_SERVICES.filter(requested).every((service) => doneFor(service)) &&
      REQUIRED_RESTRICTIONS.every((type) => listed.has(type));
    items.push(
      codes.length
        ? { category: 'RESTRICTIONS', status: 'FOUND', ...base, codes }
        : complete
          ? { category: 'RESTRICTIONS', status: 'NO_RECORD_IN_SOURCE', ...base }
          : { category: 'RESTRICTIONS', status: 'INCONCLUSIVE' },
    );
    const debts = [...new Set(restrictionResults.flatMap((item) => item.debts))];
    // Débitos vêm "quando a base informa": lista vazia não prova que não há débito.
    if (debts.length) items.push({ category: 'DEBTS', status: 'FOUND', ...base, codes: debts });
  }

  if (requested('leilao')) {
    const r = doneFor('leilao');
    items.push(
      r?.auctionBase === false
        ? { category: 'AUCTION', status: 'UNAVAILABLE' }
        : r?.auctionBase === true && r.auctionCount !== null && r.auctionCount > 0
          ? { category: 'AUCTION', status: 'FOUND', ...base, count: r.auctionCount }
          : r?.auctionBase === true && r.auctionCount === 0
            ? { category: 'AUCTION', status: 'NO_RECORD_IN_SOURCE', ...base }
            : { category: 'AUCTION', status: 'INCONCLUSIVE' },
    );
  }

  if (requested('historico-km')) {
    const r = doneFor('historico-km');
    items.push(
      r?.kmInconsistent === true
        ? {
            category: 'MILEAGE',
            status: 'FOUND',
            ...base,
            codes: ['KM_QUEDA'],
            count: r.kmReadings,
          }
        : r?.kmInconsistent === false && r.kmReadings
          ? { category: 'MILEAGE', status: 'NO_RECORD_IN_SOURCE', ...base, count: r.kmReadings }
          : { category: 'MILEAGE', status: 'INCONCLUSIVE' },
    );
  }

  // Sinistro só vem na consulta completa (R$ 34,92), fora do pacote.
  const known = new Set(items.map((item) => item.category));
  for (const category of ['THEFT', 'RESTRICTIONS', 'AUCTION', 'MILEAGE', 'ACCIDENT', 'DEBTS'])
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
  services = DEFAULT_SERVICES,
  fetchImpl = fetch,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  pollMs = 3000,
  maxWaitMs = 45000,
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
        // `manual`: redirecionamento chega como 3xx e é recusado abaixo (o Worker não aceita `error`).
        redirect: 'manual',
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
    // Espera a primeira volta antes de perguntar: o sandbox leva alguns segundos e o limite é
    // de 60 requisições por minuto com a chave de teste.
    await sleep(pollMs);
    for (;;) {
      let raw;
      try {
        raw = await call(`/consultas/${created.id}`, { method: 'GET' });
      } catch (error) {
        // Limite ou falha momentânea ao acompanhar não cobra de novo: espera e tenta outra vez.
        if (!(error instanceof HistoryError) || !['LIMIT', 'UNAVAILABLE'].includes(error.code))
          throw error;
        if (now() >= deadline) return { service, state: 'TIMEOUT' };
        await sleep(pollMs * 2);
        continue;
      }
      const result = readResult(service, raw);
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
