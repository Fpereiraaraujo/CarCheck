import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

import { gatewayOptions } from './config.mjs';
import { createHandler, int, MAX_BODY } from './gateway.mjs';

export { validContext } from './gateway.mjs';

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('BODY_TOO_LARGE');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** O mesmo servidor em Node, para o piloto no PC e os testes. */
export function createGateway({ dbPath = ':memory:', ...options }) {
  const db = new DatabaseSync(dbPath);
  const handle = createHandler({ db, ...options });
  const server = createServer(async (req, res) => {
    const { status, data } = await handle({
      method: req.method,
      path: req.url,
      authorization: req.headers.authorization,
      client: req.socket.remoteAddress,
      readBody: () => readBody(req),
    });
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = createGateway({
    dbPath: process.env.CARCHECK_AI_DB ?? 'carcheck-ai.sqlite',
    ...gatewayOptions(process.env),
  });
  server.listen(int(process.env.PORT, 4317), process.env.CARCHECK_AI_HOST ?? '127.0.0.1');
}
