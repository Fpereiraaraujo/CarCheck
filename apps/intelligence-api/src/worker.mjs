import { gatewayOptions } from './config.mjs';
import { authenticate, createHandler, deviceToken, MAX_BODY } from './gateway.mjs';

const json = (status, data) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

/** SQLite do Durable Object com a mesma forma do node:sqlite usada pelo servidor. */
export function durableDatabase(sql) {
  return {
    exec: (query) => void sql.exec(query),
    prepare: (query) => ({
      run: (...values) => void sql.exec(query, ...values).toArray(),
      get: (...values) => sql.exec(query, ...values).toArray()[0],
    }),
  };
}

async function readBody(request) {
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY) throw new Error('BODY_TOO_LARGE');
  return Buffer.from(body).toString('utf8');
}

/**
 * Um único objeto guarda consumo e limites. Assim o teto de gasto vale para todos os pedidos, mesmo
 * que cheguem juntos.
 */
export class Gateway {
  constructor(ctx, env) {
    this.handle = createHandler({ db: durableDatabase(ctx.storage.sql), ...gatewayOptions(env) });
  }

  async fetch(request) {
    const { status, data } = await this.handle({
      method: request.method,
      path: new URL(request.url).pathname,
      authorization: request.headers.get('authorization'),
      client: request.headers.get('cf-connecting-ip'),
      readBody: () => readBody(request),
    });
    return json(status, data);
  }
}

export default {
  /** Pedido sem credencial ou grande demais para aqui, sem gastar a cota do objeto. */
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method === 'GET' && pathname === '/health') return json(200, { ok: true });
    if (!pathname.startsWith('/v1/')) return json(404, { error: 'NOT_FOUND' });
    let options;
    try {
      options = gatewayOptions(env);
    } catch {
      return json(503, { error: 'UNAVAILABLE' });
    }
    const header = request.headers.get('authorization');
    const device =
      options.config.devicesEnabled && (pathname === '/v1/devices' || deviceToken(header));
    if (!device && !authenticate(header, options.accounts))
      return json(401, { error: 'UNAUTHORIZED' });
    if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY)
      return json(400, { error: 'INVALID' });
    return env.GATEWAY.get(env.GATEWAY.idFromName('raiox')).fetch(request);
  },
};
