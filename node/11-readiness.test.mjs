// Run: node --test node/11-readiness.test.mjs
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

function routes(check) {
  return async (req, res) => {
    if (req.url === '/health') return res.writeHead(200).end('alive');
    if (req.url !== '/ready') return res.writeHead(404).end();
    try {
      const ready = await check();
      res.writeHead(ready ? 200 : 503).end(ready ? 'ready' : 'not ready');
    } catch {
      res.writeHead(503).end('not ready');
    }
  };
}

test('readiness recovers without restarting a live process', async t => {
  let mode = 'down';
  const base = await start(t, routes(async () => {
    if (mode === 'down') throw new Error('synthetic dependency failure');
    return mode === 'up';
  }));
  for (const [path, code, body] of [
    ['/health', 200, 'alive'], ['/ready', 503, 'not ready'],
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, code);
    assert.equal(await response.text(), body);
  }
  mode = 'warming';
  const warming = await fetch(base + '/ready');
  assert.equal(warming.status, 503);
  await warming.text();
  mode = 'up';
  const ready = await fetch(base + '/ready');
  assert.equal(ready.status, 200);
  assert.equal(await ready.text(), 'ready');
});
