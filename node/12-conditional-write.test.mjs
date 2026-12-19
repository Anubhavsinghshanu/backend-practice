// Run: node --test node/12-conditional-write.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';

async function start(t, handler) {
  const server = createServer(handler);
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

/* Exercise contract: a single strong quoted version tag is required for writes. */
test('two clients cannot overwrite the same version', async t => {
  let revision = 1;
  let value = 'first';
  const tag = () => '"' + revision + '"';
  const base = await start(t, async (req, res) => {
    if (req.url !== '/') return res.writeHead(404).end();
    if (req.method !== 'GET' && req.method !== 'PUT') return res.writeHead(405, { Allow: 'GET, PUT' }).end();
    if (req.method === 'GET') return res.writeHead(200, { ETag: tag() }).end(value);
    const parts = [];
    for await (const part of req) parts.push(part);
    const given = req.headers['if-match'];
    if (given === undefined) return res.writeHead(428).end();
    if (!/^"[1-9][0-9]*"$/.test(given)) return res.writeHead(400).end();
    if (given !== tag()) return res.writeHead(412).end();
    value = Buffer.concat(parts).toString('utf8');
    revision++;
    res.writeHead(204, { ETag: tag() }).end();
  });
  const read = async () => {
    const response = await fetch(base);
    return [response.headers.get('etag'), await response.text()];
  };
  const [etag] = await read();
  const put = (body, version) => fetch(base, {
    method: 'PUT', body, headers: version ? { 'If-Match': version } : {},
  });
  assert.equal((await put('unconditional')).status, 428);
  assert.equal((await put('weak', 'W/' + etag)).status, 400);
  const accepted = await put('winner', etag);
  assert.equal(accepted.status, 204);
  assert.equal((await put('stale', etag)).status, 412);
  assert.deepEqual(await read(), [accepted.headers.get('etag'), 'winner']);
});
