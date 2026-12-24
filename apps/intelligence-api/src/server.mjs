import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { createOpenAIProvider, PROMPT_VERSION, validAnswer } from './provider.mjs';
import { createFipeProvider, MarketPriceError, requestMarketPrice } from './fipe.mjs';
import { disabledHistoryProvider } from './vehicleHistory.mjs';
import { createZapcarHistoryProvider, HistoryError } from './zapcarHistory.mjs';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const str = (value, max = 120) => typeof value === 'string' && value.length <= max;
const int = (value, fallback) =>
  Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
const INTENTS = new Set([
  'analysis',
  'question',
  'dtc',
  'sensor',
  'report',
  'alert',
  'trip',
  'purchase',
  'component',
]);
const SOURCES = new Set(['ECU', 'SCANNER', 'USER', 'CATALOG', 'RULE', 'TRIP']);
const privateText =
  /\b[A-HJ-NPR-Z0-9]{17}\b|\b[A-Z]{3}[- ]?\d[A-Z0-9]\d{2}\b|[-+]?\d{1,3}\.\d{4,}\s*[,;]\s*[-+]?\d{1,3}\.\d{4,}|\b[\w.+-]+@[\w.-]+\.[A-Z]{2,}\b|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b(?:sk|rk|pk)-[\w-]{12,}\b|\b(?:api[_ -]?key|senha|password|token|credencial)\s*[:=]\s*\S+/i;

export function validContext(c) {
  if (
    !c ||
    c.version !== 1 ||
    !c.vehicle ||
    typeof c.connected !== 'boolean' ||
    !Array.isArray(c.evidence) ||
    c.evidence.length > 60
  )
    return false;
  if (
    !['make', 'model', 'engine'].every((key) => str(c.vehicle[key])) ||
    !(c.vehicle.fuel === null || str(c.vehicle.fuel)) ||
    !(c.vehicle.year === null || Number.isInteger(c.vehicle.year))
  )
    return false;
  if (
    !(c.checkedAt === null || Number.isFinite(c.checkedAt)) ||
    ![null, 'COMPLETE', 'PARTIAL', 'INCONCLUSIVE'].includes(c.completeness) ||
    ![null, 'COMPLETED', 'FAILED', 'CANCELLED'].includes(c.execution) ||
    ![null, 'UNKNOWN', 'ATTENTION', 'POTENTIALLY_SERIOUS', 'NO_CODES_DETECTED'].includes(c.severity)
  )
    return false;
  if (
    !Array.isArray(c.limitations) ||
    c.limitations.length > 10 ||
    !c.limitations.every((v) => str(v, 500))
  )
    return false;
  const ids = new Set();
  return c.evidence.every((e) => {
    if (
      !e ||
      !str(e.id) ||
      ids.has(e.id) ||
      !str(e.label) ||
      !str(e.status) ||
      !SOURCES.has(e.source) ||
      !(e.at === null || Number.isFinite(e.at)) ||
      !(e.unit === null || str(e.unit)) ||
      !(e.kind === null || str(e.kind))
    )
      return false;
    ids.add(e.id);
    return (
      e.value === null ||
      ((e.status === 'OK' || e.status === 'REFERENCE') &&
        (str(e.value, 500) || Number.isFinite(e.value) || typeof e.value === 'boolean'))
    );
  });
}

/** Projeção fechada: campos adicionais trazidos pelo cliente não chegam ao provedor. */
function minimalContext(c) {
  const { make, model, year, engine, fuel } = c.vehicle;
  return {
    version: 1,
    vehicle: { make, model, year, engine, fuel },
    checkedAt: c.checkedAt,
    connected: c.connected,
    completeness: c.completeness,
    execution: c.execution,
    severity: c.severity,
    evidence: c.evidence.map(({ id, label, status, at, source, value, unit, kind }) => ({
      id,
      label,
      status,
      at,
      source,
      value,
      unit,
      kind,
    })),
    limitations: c.limitations,
  };
}

export function createGateway({
  dbPath = ':memory:',
  accounts = [],
  provider,
  marketProvider,
  historyProvider,
  config = {},
}) {
  const limits = {
    monthly: 100,
    perMinute: 6,
    globalMicroUsd: 5_000_000,
    userMicroUsd: 150_000,
    inputTokens: 14000,
    outputTokens: 1000,
    inputPrice: 0.1,
    outputPrice: 0.5,
    model: 'gpt-6-luna',
    ...config,
  };
  if (![limits.inputPrice, limits.outputPrice].every((n) => Number.isFinite(n) && n > 0))
    throw new Error('CONFIG');
  const db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE IF NOT EXISTS vehicles (id TEXT PRIMARY KEY, owner TEXT NOT NULL, local_id TEXT NOT NULL, UNIQUE(owner, local_id));
    CREATE TABLE IF NOT EXISTS usage (id TEXT PRIMARY KEY, owner TEXT NOT NULL, month TEXT NOT NULL, at INTEGER NOT NULL, cost INTEGER NOT NULL, input INTEGER NOT NULL, output INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS feedback (owner TEXT NOT NULL, request_id TEXT NOT NULL, helpful INTEGER NOT NULL, PRIMARY KEY (owner, request_id));
    CREATE TABLE IF NOT EXISTS fipe_calls (at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS market_attempts (owner TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS history_lookups (owner TEXT NOT NULL, at INTEGER NOT NULL, environment TEXT NOT NULL);`);
  const history =
    historyProvider ??
    (config.historyKey
      ? createZapcarHistoryProvider({
          apiKey: config.historyKey,
          allowLive: config.historyLiveAuthorized === true,
        })
      : null);
  const historyDaily = int(config.historyDaily, 20);
  const historyMonthlyLive = int(config.historyMonthlyLive, 0);
  const marketDaily = Math.min(int(config.fipeDaily, 400), config.fipeToken ? 900 : 450);
  const market =
    marketProvider ??
    (config.fipeEnabled
      ? createFipeProvider({
          token: config.fipeToken,
          cacheEnabled: config.fipeCacheEnabled === true,
          reserveCall: (at) => {
            db.prepare('DELETE FROM fipe_calls WHERE at<=?').run(at - 86400000);
            if (db.prepare('SELECT COUNT(*) AS count FROM fipe_calls').get().count >= marketDaily)
              return false;
            db.prepare('INSERT INTO fipe_calls VALUES (?)').run(at);
            return true;
          },
        })
      : null);
  const cache = new Map();
  const inflight = new Map();
  let failures = 0;
  let circuitUntil = 0;
  const authenticate = (header) => {
    if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length > 300)
      return null;
    const digest = Buffer.from(hash(header.slice(7)), 'hex');
    return (
      accounts.find(
        (a) =>
          typeof a.id === 'string' &&
          /^[a-f0-9]{64}$/.test(a.tokenHash) &&
          timingSafeEqual(digest, Buffer.from(a.tokenHash, 'hex')),
      )?.id ?? null
    );
  };
  const month = (now) => new Date(now).toISOString().slice(0, 7);
  const rate = (input, output) =>
    Math.ceil(input * limits.inputPrice + output * limits.outputPrice);
  /** Limites do plano da conta (opcionais); sem eles valem os do servidor. */
  const planOf = (owner) => {
    const plan = accounts.find((a) => a.id === owner)?.limits;
    return {
      monthly: int(plan?.monthly, limits.monthly),
      microUsd: int(plan?.microUsd, limits.userMicroUsd),
    };
  };
  const usageOf = (owner, now) =>
    db
      .prepare(
        'SELECT COUNT(*) AS count, COALESCE(SUM(cost),0) AS cost, COALESCE(SUM(input),0) AS input, COALESCE(SUM(output),0) AS output FROM usage WHERE owner=? AND month=?',
      )
      .get(owner, month(now));
  const reserve = (owner, now) => {
    const current = month(now);
    const user = usageOf(owner, now);
    const plan = planOf(owner);
    const minute = db
      .prepare('SELECT COUNT(*) AS count FROM usage WHERE owner=? AND at>?')
      .get(owner, now - 60000).count;
    const total = db
      .prepare('SELECT COALESCE(SUM(cost),0) AS cost FROM usage WHERE month=?')
      .get(current).cost;
    const cost = rate(limits.inputTokens, limits.outputTokens);
    if (
      user.count >= plan.monthly ||
      minute >= limits.perMinute ||
      user.cost + cost > plan.microUsd ||
      total + cost > limits.globalMicroUsd
    )
      return null;
    const id = randomUUID();
    db.prepare('INSERT INTO usage VALUES (?,?,?,?,?,?,?)').run(id, owner, current, now, cost, 0, 0);
    return id;
  };
  const authorizeVehicle = (owner, id) =>
    !!db.prepare('SELECT id FROM vehicles WHERE id=? AND owner=?').get(id, owner);
  const send = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };
  async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 32000) throw new Error('BODY_TOO_LARGE');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  const server = createServer(async (req, res) => {
    const owner = authenticate(req.headers.authorization);
    if (!owner) return send(res, 401, { error: 'UNAUTHORIZED' });
    try {
      if (req.method !== 'POST') return send(res, 405, { error: 'METHOD' });
      const body = await readBody(req);
      if (req.url === '/v1/vehicle-history/capabilities')
        return send(res, 200, (history ?? disabledHistoryProvider).capabilities());
      if (req.url === '/v1/vehicle-history/lookup') {
        if (!history) return send(res, 503, { error: 'HISTORY_DISABLED' });
        if (body?.consent !== true || typeof body.plate !== 'string')
          return send(res, 400, { error: 'INVALID' });
        const now = Date.now();
        db.prepare('DELETE FROM history_lookups WHERE at<=?').run(now - 31 * 86400000);
        const daily = db
          .prepare('SELECT COUNT(*) AS count FROM history_lookups WHERE owner=? AND at>?')
          .get(owner, now - 86400000).count;
        const live = db
          .prepare(
            "SELECT COUNT(*) AS count FROM history_lookups WHERE environment='live' AND at>?",
          )
          .get(now - 30 * 86400000).count;
        if (daily >= historyDaily || (history.environment === 'live' && live >= historyMonthlyLive))
          return send(res, 429, { error: 'LIMIT' });
        // A placa só passa por aqui a caminho do fornecedor: não é gravada nem registrada.
        db.prepare('INSERT INTO history_lookups VALUES (?,?,?)').run(
          owner,
          now,
          history.environment,
        );
        try {
          return send(res, 200, await history.lookup(owner, body.plate));
        } catch (error) {
          const code = error instanceof HistoryError ? error.code : 'UNAVAILABLE';
          return send(
            res,
            code === 'INVALID'
              ? 400
              : code === 'NOT_FOUND'
                ? 404
                : code === 'LIMIT'
                  ? 429
                  : code === 'NO_BALANCE'
                    ? 402
                    : 503,
            { error: code },
          );
        }
      }
      if (req.url === '/v1/vehicle-history/quotes')
        return send(res, 503, { error: 'HISTORY_DISABLED' });
      if (req.url === '/v1/market-prices') {
        if (!market) return send(res, 503, { error: 'DISABLED' });
        const now = Date.now();
        db.prepare('DELETE FROM market_attempts WHERE at<=?').run(now - 86400000);
        const daily = db
          .prepare('SELECT COUNT(*) AS count FROM market_attempts WHERE owner=?')
          .get(owner).count;
        const minute = db
          .prepare('SELECT COUNT(*) AS count FROM market_attempts WHERE owner=? AND at>?')
          .get(owner, now - 60000).count;
        if (daily >= 100 || minute >= 15) return send(res, 429, { error: 'LIMIT' });
        db.prepare('INSERT INTO market_attempts VALUES (?,?)').run(owner, now);
        try {
          return send(res, 200, await requestMarketPrice(market, body));
        } catch (error) {
          const code = error instanceof MarketPriceError ? error.code : 'UNAVAILABLE';
          return send(
            res,
            code === 'INVALID' ? 400 : code === 'NOT_FOUND' ? 404 : code === 'LIMIT' ? 429 : 503,
            { error: code },
          );
        }
      }
      if (req.url === '/v1/usage') {
        const now = Date.now();
        const used = usageOf(owner, now);
        return send(res, 200, { month: month(now), ...used, limits: planOf(owner) });
      }
      if (req.url === '/v1/vehicles') {
        if (!str(body?.localId, 80) || !body.localId) return send(res, 400, { error: 'INVALID' });
        const existing = db
          .prepare('SELECT id FROM vehicles WHERE owner=? AND local_id=?')
          .get(owner, body.localId);
        if (existing) return send(res, 200, { id: existing.id });
        if (db.prepare('SELECT COUNT(*) AS n FROM vehicles WHERE owner=?').get(owner).n >= 20)
          return send(res, 429, { error: 'LIMIT' });
        const id = randomUUID();
        db.prepare('INSERT INTO vehicles VALUES (?,?,?)').run(id, owner, body.localId);
        return send(res, 201, { id });
      }
      if (req.url === '/v1/feedback') {
        if (
          !str(body?.requestId) ||
          typeof body.helpful !== 'boolean' ||
          !db.prepare('SELECT id FROM usage WHERE id=? AND owner=?').get(body.requestId, owner)
        )
          return send(res, 404, { error: 'NOT_FOUND' });
        db.prepare('INSERT OR REPLACE INTO feedback VALUES (?,?,?)').run(
          owner,
          body.requestId,
          Number(body.helpful),
        );
        return send(res, 200, { ok: true });
      }
      if (req.url !== '/v1/analyze') return send(res, 404, { error: 'NOT_FOUND' });
      if (!str(body?.vehicleId) || !authorizeVehicle(owner, body.vehicleId))
        return send(res, 404, { error: 'NOT_FOUND' });
      if (
        body.consent !== true ||
        !INTENTS.has(body.intent) ||
        !str(body.question, 1000) ||
        !body.question.trim() ||
        !validContext(body.context)
      )
        return send(res, 400, { error: 'INVALID' });
      const context = minimalContext(body.context);
      const payload = JSON.stringify({ context, question: body.question });
      if (Buffer.byteLength(payload) > 12000 || privateText.test(payload))
        return send(res, 400, { error: 'INVALID' });
      const key = hash(
        JSON.stringify([
          owner,
          body.vehicleId,
          limits.model,
          PROMPT_VERSION,
          body.intent,
          body.question,
          context,
        ]),
      );
      const cached = cache.get(key);
      if (cached && cached.until > Date.now()) return send(res, 200, cached.data);
      if (inflight.has(key)) return send(res, 200, await inflight.get(key));
      if (Date.now() < circuitUntil) return send(res, 503, { error: 'UNAVAILABLE' });
      const id = reserve(owner, Date.now());
      if (!id) return send(res, 429, { error: 'LIMIT' });
      const task = (async () => {
        const { answer, usage } = await provider.analyze({
          context,
          intent: body.intent,
          question: body.question,
          consent: true,
        });
        if (
          !Number.isSafeInteger(usage?.input) ||
          usage.input < 0 ||
          !Number.isSafeInteger(usage.output) ||
          usage.output < 0
        )
          throw new Error('INVALID_RESPONSE');
        db.prepare('UPDATE usage SET cost=?, input=?, output=? WHERE id=?').run(
          rate(usage.input, usage.output),
          usage.input,
          usage.output,
          id,
        );
        if (!validAnswer(answer, context.evidence)) throw new Error('INVALID_RESPONSE');
        failures = 0;
        const data = {
          ...answer,
          requestId: id,
          generatedAt: Date.now(),
          model: limits.model,
          promptVersion: PROMPT_VERSION,
        };
        if (cache.size >= 100) cache.delete(cache.keys().next().value);
        cache.set(key, { data, until: Date.now() + 300000 });
        return data;
      })();
      inflight.set(key, task);
      try {
        return send(res, 200, await task);
      } finally {
        inflight.delete(key);
      }
    } catch (error) {
      if (error instanceof SyntaxError || error.message === 'BODY_TOO_LARGE')
        return send(res, 400, { error: 'INVALID' });
      // Só o motivo, sem pergunta, contexto ou resposta.
      if (/^(OPENAI_\d{3}|INVALID_RESPONSE|UNAVAILABLE)$/.test(error.message))
        console.warn(`IA: ${error.message}`);
      else console.warn(`Falha: ${error.name}`);
      if (++failures >= 3) {
        failures = 0;
        circuitUntil = Date.now() + 30000;
      }
      return send(res, 503, { error: 'UNAVAILABLE' });
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const model = process.env.CARCHECK_AI_MODEL ?? 'gpt-6-luna';
  const accounts = JSON.parse(process.env.CARCHECK_AI_ACCOUNTS ?? '[]');
  if (!Array.isArray(accounts) || accounts.length === 0)
    throw new Error('Configure CARCHECK_AI_ACCOUNTS');
  const outputTokens = int(process.env.CARCHECK_AI_OUTPUT_TOKENS, 1000);
  const server = createGateway({
    dbPath: process.env.CARCHECK_AI_DB ?? 'carcheck-ai.sqlite',
    accounts,
    provider: createOpenAIProvider({
      apiKey: process.env.OPENAI_API_KEY,
      model,
      outputTokens,
      timeoutMs: 20000,
    }),
    config: {
      model,
      outputTokens,
      monthly: int(process.env.CARCHECK_AI_MONTHLY_QUERIES, 100),
      globalMicroUsd: int(process.env.CARCHECK_AI_BUDGET_MICRO_USD, 5_000_000),
      userMicroUsd: int(process.env.CARCHECK_AI_USER_MICRO_USD, 150_000),
      inputPrice: Number(process.env.CARCHECK_AI_INPUT_RATE ?? 0.1),
      outputPrice: Number(process.env.CARCHECK_AI_OUTPUT_RATE ?? 0.5),
      fipeEnabled: process.env.CARCHECK_FIPE_ENABLED === '1',
      fipeCacheEnabled: process.env.CARCHECK_FIPE_CACHE_AUTHORIZED === '1',
      fipeToken: process.env.CARCHECK_FIPE_TOKEN,
      fipeDaily: int(process.env.CARCHECK_FIPE_DAILY_QUERIES, 400),
      historyKey: process.env.CARCHECK_HISTORY_ZAPCAR_KEY,
      historyLiveAuthorized: process.env.CARCHECK_HISTORY_LIVE_AUTHORIZED === '1',
      historyDaily: int(process.env.CARCHECK_HISTORY_DAILY, 20),
      historyMonthlyLive: int(process.env.CARCHECK_HISTORY_MONTHLY_LIVE, 0),
    },
  });
  server.listen(int(process.env.PORT, 4317), process.env.CARCHECK_AI_HOST ?? '127.0.0.1');
}
