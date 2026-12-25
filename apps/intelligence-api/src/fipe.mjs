const BASE_URL = 'https://fipe.parallelum.com.br/api/v2';
const DAY = 24 * 60 * 60 * 1000;
const MAX_CACHE = 100;

export class MarketPriceError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function requireCode(value, pattern = /^\d{1,10}$/) {
  if (typeof value !== 'string' || !pattern.test(value)) throw new MarketPriceError('INVALID');
  return value;
}

const referenceCode = (value) => requireCode(value);
const yearCode = (value) => requireCode(value, /^\d{4,5}-\d{1,3}$/);
const fipeCode = (value) => requireCode(value, /^\d{6}-\d$/);
const validText = (value, max = 200) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;

export function brlMinor(text) {
  if (typeof text !== 'string') throw new MarketPriceError('INVALID_RESPONSE');
  const match = /^R\$\s*((?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2})),(\d{2})$/.exec(text.trim());
  if (!match) throw new MarketPriceError('INVALID_RESPONSE');
  const amount = Number(match[1].replace(/\./g, '')) * 100 + Number(match[2]);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new MarketPriceError('INVALID_RESPONSE');
  return amount;
}

/** A lista de tabelas vem como "dezembro/2026" e a cotação como "dezembro de 2026": sai uma forma só. */
export const monthLabel = (text) => text.trim().replace(/\s*\/\s*/, ' de ');

function options(raw, pattern) {
  if (!Array.isArray(raw) || raw.length > 10000) throw new MarketPriceError('INVALID_RESPONSE');
  return raw.map((entry) => {
    if (
      !entry ||
      typeof entry.code !== 'string' ||
      !pattern.test(entry.code) ||
      !validText(entry.name)
    )
      throw new MarketPriceError('INVALID_RESPONSE');
    return { code: entry.code, name: entry.name };
  });
}

function references(raw) {
  if (!Array.isArray(raw) || raw.length > 600) throw new MarketPriceError('INVALID_RESPONSE');
  return raw.map((entry) => {
    if (
      !entry ||
      !/^\d{1,10}$/.test(entry.code) ||
      typeof entry.code !== 'string' ||
      !validText(entry.month, 40)
    )
      throw new MarketPriceError('INVALID_RESPONSE');
    return { code: entry.code, name: monthLabel(entry.month) };
  });
}

function price(raw, yearId, referenceId, at, expectedCode = null) {
  if (
    !raw ||
    raw.vehicleType !== 1 ||
    !validText(raw.brand) ||
    !validText(raw.model) ||
    !validText(raw.fuel, 40) ||
    !validText(raw.referenceMonth, 40) ||
    typeof raw.codeFipe !== 'string' ||
    !/^\d{6}-\d$/.test(raw.codeFipe) ||
    !Number.isInteger(raw.modelYear) ||
    (expectedCode && raw.codeFipe !== expectedCode) ||
    raw.modelYear !== Number(yearId.split('-')[0])
  )
    throw new MarketPriceError('INVALID_RESPONSE');
  return {
    provider: 'PARALLELUM',
    fipeCode: raw.codeFipe,
    yearId,
    modelYear: raw.modelYear,
    fuel: raw.fuel,
    description: `${raw.brand} ${raw.model}`,
    referenceId,
    referenceMonth: monthLabel(raw.referenceMonth),
    valueMinor: brlMinor(raw.price),
    retrievedAt: at,
    currency: 'BRL',
  };
}

/** Porta fechada de preços. A utilização real requer habilitação expressa no gateway. */
export function createFipeProvider({
  fetchImpl = fetch,
  token,
  cacheEnabled = false,
  maxDaily = 400,
  now = Date.now,
  reserveCall,
} = {}) {
  const cache = new Map();
  const inFlight = new Map();
  let calls = [];
  let waitUntil = 0;
  const reserve = (at) => {
    if (reserveCall) return reserveCall(at);
    calls = calls.filter((time) => time > at - DAY);
    if (calls.length >= maxDaily) return false;
    calls.push(at);
    return true;
  };
  async function request(path, normalize) {
    const at = now();
    const cached = cache.get(path);
    if (cached && cached.until > at) return cached.value;
    if (inFlight.has(path)) return inFlight.get(path);
    if (at < waitUntil || !reserve(at)) throw new MarketPriceError('LIMIT');
    const task = (async () => {
      let response;
      try {
        response = await fetchImpl(BASE_URL + path, {
          method: 'GET',
          headers: token ? { 'X-Subscription-Token': token } : {},
          // `manual`: redirecionamento chega como 3xx e é recusado abaixo (o Worker não aceita `error`).
          redirect: 'manual',
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new MarketPriceError('UNAVAILABLE');
      }
      if (response.status === 429) {
        const retry = response.headers.get('retry-after');
        const delay =
          retry && /^\d+$/.test(retry)
            ? Number(retry) * 1000
            : retry
              ? Date.parse(retry) - now()
              : NaN;
        waitUntil = now() + (Number.isFinite(delay) && delay > 0 ? delay : DAY);
        throw new MarketPriceError('LIMIT');
      }
      if (response.status === 404) throw new MarketPriceError('NOT_FOUND');
      if (!response.ok) throw new MarketPriceError('UNAVAILABLE');
      let data;
      try {
        data = normalize(await response.json(), now());
      } catch (error) {
        throw error instanceof MarketPriceError ? error : new MarketPriceError('INVALID_RESPONSE');
      }
      if (cacheEnabled) {
        if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
        cache.set(path, { value: data, until: now() + (path === '/references' ? 3600000 : DAY) });
      }
      return data;
    })();
    inFlight.set(path, task);
    try {
      return await task;
    } finally {
      inFlight.delete(path);
    }
  }
  const ref = (code) => `?reference=${referenceCode(code)}`;
  return {
    listReferences: () => request('/references', references),
    listBrands: (reference) =>
      request('/cars/brands' + ref(reference), (data) => options(data, /^\d{1,10}$/)),
    listModels: (brand, reference) =>
      request(`/cars/brands/${requireCode(brand)}/models` + ref(reference), (data) =>
        options(data, /^\d{1,10}$/),
      ),
    listYears: (brand, model, reference) =>
      request(
        `/cars/brands/${requireCode(brand)}/models/${requireCode(model)}/years` + ref(reference),
        (data) => options(data, /^\d{4,5}-\d{1,3}$/),
      ),
    listYearsByCode: (code, reference) =>
      request(`/cars/${fipeCode(code)}/years` + ref(reference), (data) =>
        options(data, /^\d{4,5}-\d{1,3}$/),
      ),
    getPriceBySelection: (brand, model, year, reference) =>
      request(
        `/cars/brands/${requireCode(brand)}/models/${requireCode(model)}/years/${yearCode(year)}` +
          ref(reference),
        (data, at) => price(data, year, reference, at),
      ),
    getPriceByFipeCode: (code, year, reference) =>
      request(`/cars/${fipeCode(code)}/years/${yearCode(year)}` + ref(reference), (data, at) =>
        price(data, year, reference, at, code),
      ),
  };
}

/** Apenas as operações e parâmetros autorizados; nenhum URL fornecido pelo cliente. */
export function requestMarketPrice(provider, body) {
  switch (body?.action) {
    case 'references':
      return provider.listReferences();
    case 'brands':
      return provider.listBrands(body.reference);
    case 'models':
      return provider.listModels(body.brandId, body.reference);
    case 'years':
      return provider.listYears(body.brandId, body.modelId, body.reference);
    case 'selection':
      return provider.getPriceBySelection(body.brandId, body.modelId, body.yearId, body.reference);
    case 'code-years':
      return provider.listYearsByCode(body.fipeCode, body.reference);
    case 'code':
      return provider.getPriceByFipeCode(body.fipeCode, body.yearId, body.reference);
    default:
      throw new MarketPriceError('INVALID');
  }
}
