// Day 01: test an HTTP health endpoint through a real local socket.
// Run: node --test node/01-health.test.mjs
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';

function handleRequest(req, res) {
  const path = new URL(req.url, 'http://localhost').pathname;
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };

  if (path !== '/health') return send(404, { error: 'not_found' });
  if (req.method !== 'GET') {
    res.setHeader('allow', 'GET');
    return send(405, { error: 'method_not_allowed' });
  }

  return send(200, { status: 'ok' });
}

test('liveness endpoint exposes an explicit HTTP contract', async (t) => {
  const server = createServer(handleRequest);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));

  const base = 'http://127.0.0.1:' + server.address().port;

  await t.test('GET /health returns JSON 200', async () => {
    const res = await fetch(base + '/health');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^application\/json\b/);
    assert.deepEqual(await res.json(), { status: 'ok' });
  });

  await t.test('an unknown path returns JSON 404', async () => {
    const res = await fetch(base + '/missing');
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'not_found' });
  });

  await t.test('POST /health returns 405 and advertises GET', async () => {
    const res = await fetch(base + '/health', { method: 'POST' });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'GET');
    assert.deepEqual(await res.json(), { error: 'method_not_allowed' });
  });
});
