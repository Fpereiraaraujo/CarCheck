import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { PROMPT_VERSION, validAnswer } from './provider.mjs';
import { createPlateProvider, PlateError } from './plateLookup.mjs';
import { createFipeProvider, MarketPriceError, requestMarketPrice } from './fipe.mjs';
import { disabledHistoryProvider } from './vehicleHistory.mjs';
import { createZapcarHistoryProvider, HistoryError } from './zapcarHistory.mjs';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const str = (value, max = 120) => typeof value === 'string' && value.length <= max;
export const int = (value, fallback) =>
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
const REPORT_REASONS = new Set(['OFFENSIVE', 'DANGEROUS', 'OTHER']);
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

const bearer = (header) =>
  typeof header === 'string' && header.startsWith('Bearer ') && header.length <= 300
    ? header.slice(7)
    : null;

const DEVICE_TOKEN = /^rx_[A-Za-z0-9_-]{43}$/;
/** Credencial com a forma das de aparelho. Se ela existe mesmo, só o banco sabe. */
export function deviceToken(header) {
  const token = bearer(header);
  return token && DEVICE_TOKEN.test(token) ? token : null;
}

/** Rede do pedido, só para limitar cadastros: resumo com o dia, apagado em 24 h. */
function networkOf(client, now) {
  const ip = String(client ?? 'desconhecido');
  // Em IPv6 cada casa recebe uma faixa inteira: vale o prefixo.
  const network = ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip;
  return hash(`${new Date(now).toISOString().slice(0, 10)}:${network}`);
}

/** Contas com código próprio, definidas por quem opera o servidor. Devolve o id ou null. */
export function authenticate(header, accounts) {
  const code = bearer(header);
  if (!code) return null;
  const digest = Buffer.from(hash(code), 'hex');
  return (
    accounts.find(
      (a) =>
        typeof a.id === 'string' &&
        /^[a-f0-9]{64}$/.test(a.tokenHash) &&
        timingSafeEqual(digest, Buffer.from(a.tokenHash, 'hex')),
    )?.id ?? null
  );
}

export const MAX_BODY = 32000;
const MAX_TURNS = 6;
const MAX_HISTORY_BYTES = 6000;

/**
 * Turnos anteriores da conversa, do mais antigo ao mais novo. Vêm do celular, então são dados não
 * confiáveis: formato errado recusa; turno com dado pessoal ou além do limite fica de fora.
 */
export function boundedHistory(history) {
  if (history === undefined) return [];
  if (
    !Array.isArray(history) ||
    history.length > 20 ||
    !history.every((t) => t && str(t.question, 1000) && str(t.answer, 1800))
  )
    return null;
  const kept = [];
  let size = 0;
  for (const { question, answer } of history.slice(-MAX_TURNS).reverse()) {
    const text = JSON.stringify({ question, answer });
    size += Buffer.byteLength(text);
    if (size > MAX_HISTORY_BYTES) break;
    if (!privateText.test(text)) kept.unshift({ question, answer });
  }
  return kept;
}

/**
 * Regras do servidor, sem saber onde ele roda. `db` é um SQLite síncrono com `exec` e
 * `prepare(sql).run/get`: node:sqlite no PC (server.mjs) ou Durable Object na nuvem (worker.mjs).
 */
export function createHandler({
  db,
  accounts = [],
  provider,
  marketProvider,
  historyProvider,
  plateProvider,
  config = {},
}) {
  const limits = {
    monthly: 100,
    perMinute: 6,
    daily: 60,
    dailyMicroUsd: 500_000,
    devicesPerNetwork: 20,
    devicesPerDay: 500,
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
  db.exec(`CREATE TABLE IF NOT EXISTS vehicles (id TEXT PRIMARY KEY, owner TEXT NOT NULL, local_id TEXT NOT NULL, UNIQUE(owner, local_id));
    CREATE TABLE IF NOT EXISTS usage (id TEXT PRIMARY KEY, owner TEXT NOT NULL, month TEXT NOT NULL, at INTEGER NOT NULL, cost INTEGER NOT NULL, input INTEGER NOT NULL, output INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS feedback (owner TEXT NOT NULL, request_id TEXT NOT NULL, helpful INTEGER NOT NULL, PRIMARY KEY (owner, request_id));
    CREATE TABLE IF NOT EXISTS reports (owner TEXT NOT NULL, request_id TEXT NOT NULL, reason TEXT NOT NULL, answer TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (owner, request_id));
    CREATE TABLE IF NOT EXISTS fipe_calls (at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS market_attempts (owner TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS plate_lookups (owner TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS registrations (network TEXT NOT NULL, at INTEGER NOT NULL);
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
  const plates =
    plateProvider ?? (config.plateKey ? createPlateProvider({ apiKey: config.plateKey }) : null);
  const plateDaily = int(config.plateDaily, 5);
  const plateMonthly = int(config.plateMonthly, 20);
  const cache = new Map();
  const inflight = new Map();
  let failures = 0;
  let circuitUntil = 0;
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
    const lastDay = now - 86400000;
    const daily = db
      .prepare('SELECT COUNT(*) AS count FROM usage WHERE owner=? AND at>?')
      .get(owner, lastDay).count;
    const totalDay = db
      .prepare('SELECT COALESCE(SUM(cost),0) AS cost FROM usage WHERE at>?')
      .get(lastDay).cost;
    const cost = rate(limits.inputTokens, limits.outputTokens);
    if (
      daily >= limits.daily ||
      totalDay + cost > limits.dailyMicroUsd ||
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
  const send = (status, data) => ({ status, data });
  /** Cada instalação do app ganha uma credencial própria, sem nome, e-mail ou código digitado. */
  const registerDevice = (client, now) => {
    const network = networkOf(client, now);
    db.prepare('DELETE FROM registrations WHERE at<=?').run(now - 86400000);
    const total = db.prepare('SELECT COUNT(*) AS count FROM registrations').get().count;
    const here = db
      .prepare('SELECT COUNT(*) AS count FROM registrations WHERE network=?')
      .get(network).count;
    if (total >= limits.devicesPerDay || here >= limits.devicesPerNetwork)
      return send(429, { error: 'LIMIT' });
    const token = `rx_${randomBytes(32).toString('base64url')}`;
    db.prepare('INSERT INTO registrations VALUES (?,?)').run(network, now);
    db.prepare('INSERT INTO devices VALUES (?,?,?)').run(
      `device:${randomUUID()}`,
      hash(token),
      now,
    );
    return send(201, { token });
  };
  const deviceOf = (header) => {
    const token = config.devicesEnabled ? deviceToken(header) : null;
    return token
      ? (db.prepare('SELECT id FROM devices WHERE token_hash=?').get(hash(token))?.id ?? null)
      : null;
  };
  /** `readBody` só é chamado depois da credencial aceita. Devolve `{ status, data }`. */
  return async function handle({ method, path, authorization, client, readBody }) {
    if (method === 'GET' && path === '/health') return send(200, { ok: true });
    if (config.devicesEnabled && method === 'POST' && path === '/v1/devices')
      return registerDevice(client, Date.now());
    const account = authenticate(authorization, accounts);
    const owner = account ?? deviceOf(authorization);
    if (!owner) return send(401, { error: 'UNAUTHORIZED' });
    try {
      if (method !== 'POST') return send(405, { error: 'METHOD' });
      const body = JSON.parse(await readBody());
      if (path === '/v1/vehicle-history/capabilities')
        return send(200, (history ?? disabledHistoryProvider).capabilities());
      if (path === '/v1/vehicle-history/lookup') {
        // Consulta paga nunca sai de um aparelho sem conta.
        if (!history || (history.environment === 'live' && !account))
          return send(503, { error: 'HISTORY_DISABLED' });
        if (body?.consent !== true || typeof body.plate !== 'string')
          return send(400, { error: 'INVALID' });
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
          return send(429, { error: 'LIMIT' });
        // A placa só passa por aqui a caminho do fornecedor: não é gravada nem registrada.
        db.prepare('INSERT INTO history_lookups VALUES (?,?,?)').run(
          owner,
          now,
          history.environment,
        );
        try {
          return send(200, await history.lookup(owner, body.plate));
        } catch (error) {
          const code = error instanceof HistoryError ? error.code : 'UNAVAILABLE';
          return send(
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
      if (path === '/v1/vehicle-history/quotes') return send(503, { error: 'HISTORY_DISABLED' });
      if (path === '/v1/market-prices') {
        if (!market) return send(503, { error: 'DISABLED' });
        const now = Date.now();
        db.prepare('DELETE FROM market_attempts WHERE at<=?').run(now - 86400000);
        const daily = db
          .prepare('SELECT COUNT(*) AS count FROM market_attempts WHERE owner=?')
          .get(owner).count;
        const minute = db
          .prepare('SELECT COUNT(*) AS count FROM market_attempts WHERE owner=? AND at>?')
          .get(owner, now - 60000).count;
        if (daily >= 100 || minute >= 15) return send(429, { error: 'LIMIT' });
        db.prepare('INSERT INTO market_attempts VALUES (?,?)').run(owner, now);
        try {
          return send(200, await requestMarketPrice(market, body));
        } catch (error) {
          const code = error instanceof MarketPriceError ? error.code : 'UNAVAILABLE';
          return send(
            code === 'INVALID' ? 400 : code === 'NOT_FOUND' ? 404 : code === 'LIMIT' ? 429 : 503,
            { error: code },
          );
        }
      }
      if (path === '/v1/plate-fipe') {
        if (!plates) return send(503, { error: 'DISABLED' });
        if (body?.consent !== true || typeof body.plate !== 'string')
          return send(400, { error: 'INVALID' });
        const now = Date.now();
        db.prepare('DELETE FROM plate_lookups WHERE at<=?').run(now - 31 * 86400000);
        const mine = db
          .prepare('SELECT COUNT(*) AS count FROM plate_lookups WHERE owner=? AND at>?')
          .get(owner, now - 86400000).count;
        const total = db.prepare('SELECT COUNT(*) AS count FROM plate_lookups').get().count;
        if (mine >= plateDaily || total >= plateMonthly) return send(429, { error: 'LIMIT' });
        // Conta antes de sair: pedidos juntos não passam do teto. A placa não é gravada.
        db.prepare('INSERT INTO plate_lookups VALUES (?,?)').run(owner, now);
        try {
          return send(200, await plates.lookup(body.plate));
        } catch (error) {
          const code = error instanceof PlateError ? error.code : 'UNAVAILABLE';
          const status = { INVALID: 400, NO_BALANCE: 402, NOT_FOUND: 404, LIMIT: 429 }[code] ?? 503;
          return send(status, { error: code });
        }
      }
      if (path === '/v1/usage') {
        const now = Date.now();
        const used = usageOf(owner, now);
        return send(200, { month: month(now), ...used, limits: planOf(owner) });
      }
      if (path === '/v1/vehicles') {
        if (!str(body?.localId, 80) || !body.localId) return send(400, { error: 'INVALID' });
        const existing = db
          .prepare('SELECT id FROM vehicles WHERE owner=? AND local_id=?')
          .get(owner, body.localId);
        if (existing) return send(200, { id: existing.id });
        if (db.prepare('SELECT COUNT(*) AS n FROM vehicles WHERE owner=?').get(owner).n >= 20)
          return send(429, { error: 'LIMIT' });
        const id = randomUUID();
        db.prepare('INSERT INTO vehicles VALUES (?,?,?)').run(id, owner, body.localId);
        return send(201, { id });
      }
      if (path === '/v1/feedback') {
        if (
          !str(body?.requestId) ||
          typeof body.helpful !== 'boolean' ||
          !db.prepare('SELECT id FROM usage WHERE id=? AND owner=?').get(body.requestId, owner)
        )
          return send(404, { error: 'NOT_FOUND' });
        db.prepare('INSERT OR REPLACE INTO feedback VALUES (?,?,?)').run(
          owner,
          body.requestId,
          Number(body.helpful),
        );
        return send(200, { ok: true });
      }
      if (path === '/v1/report') {
        // Denúncia de resposta da IA (ADR 0032). O texto vem do app, porque aqui ele não é guardado.
        if (
          !str(body?.requestId) ||
          !REPORT_REASONS.has(body.reason) ||
          !str(body.answer, 2000) ||
          !body.answer.trim()
        )
          return send(400, { error: 'INVALID' });
        if (!db.prepare('SELECT id FROM usage WHERE id=? AND owner=?').get(body.requestId, owner))
          return send(404, { error: 'NOT_FOUND' });
        const now = Date.now();
        db.prepare('DELETE FROM reports WHERE at<=?').run(now - 90 * 86400000);
        db.prepare('INSERT OR REPLACE INTO reports VALUES (?,?,?,?,?)').run(
          owner,
          body.requestId,
          body.reason,
          privateText.test(body.answer) ? '[texto com dado pessoal, descartado]' : body.answer,
          now,
        );
        return send(200, { ok: true });
      }
      if (path !== '/v1/analyze') return send(404, { error: 'NOT_FOUND' });
      if (!str(body?.vehicleId) || !authorizeVehicle(owner, body.vehicleId))
        return send(404, { error: 'NOT_FOUND' });
      if (
        body.consent !== true ||
        !INTENTS.has(body.intent) ||
        !str(body.question, 1000) ||
        !body.question.trim() ||
        !validContext(body.context)
      )
        return send(400, { error: 'INVALID' });
      const conversation = boundedHistory(body.history);
      if (!conversation) return send(400, { error: 'INVALID' });
      const context = minimalContext(body.context);
      const payload = JSON.stringify({ context, question: body.question });
      if (Buffer.byteLength(payload) > 12000 || privateText.test(payload))
        return send(400, { error: 'INVALID' });
      const key = hash(
        JSON.stringify([
          owner,
          body.vehicleId,
          limits.model,
          PROMPT_VERSION,
          body.intent,
          body.question,
          context,
          conversation,
        ]),
      );
      const cached = cache.get(key);
      if (cached && cached.until > Date.now()) return send(200, cached.data);
      if (inflight.has(key)) return send(200, await inflight.get(key));
      if (Date.now() < circuitUntil) return send(503, { error: 'UNAVAILABLE' });
      const id = reserve(owner, Date.now());
      if (!id) return send(429, { error: 'LIMIT' });
      const task = (async () => {
        const { answer, usage } = await provider.analyze({
          context,
          intent: body.intent,
          question: body.question,
          conversation,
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
        return send(200, await task);
      } finally {
        inflight.delete(key);
      }
    } catch (error) {
      if (error instanceof SyntaxError || error.message === 'BODY_TOO_LARGE')
        return send(400, { error: 'INVALID' });
      // Só o motivo, sem pergunta, contexto ou resposta.
      if (/^(OPENAI_\d{3}|INVALID_RESPONSE|UNAVAILABLE)$/.test(error.message))
        console.warn(`IA: ${error.message}`);
      else console.warn(`Falha: ${error.name}`);
      if (++failures >= 3) {
        failures = 0;
        circuitUntil = Date.now() + 30000;
      }
      return send(503, { error: 'UNAVAILABLE' });
    }
  };
}
