// Run: node --test node/17-enqueue-ack.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
async function listen(t, handler) {
  const server = createServer(handler);
  t.after(() => new Promise(resolve => server.close(resolve)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

test('acceptance waits for queue acknowledgment; a late failure gives no receipt', async t => {
  let entered, ack;
  const writes = [];
  const base = await listen(t, async (_req, res) => {
    entered.resolve();
    try {
      const id = await ack.promise;
      writes.push(202);
      res.writeHead(202, { Location: '/jobs/' + id }).end();
    } catch {
      writes.push(503);
      res.writeHead(503).end();
    }
  });
  for (const accepted of [true, false]) {
    entered = Promise.withResolvers();
    ack = Promise.withResolvers();
    const response = fetch(base, { method: 'POST' });
    await entered.promise;
    assert.equal(writes.length, accepted ? 0 : 1);
    if (accepted) ack.resolve('fixture-42'); else ack.reject(Error('producer failed'));
    const finished = await response;
    assert.equal(finished.status, accepted ? 202 : 503);
    assert.equal(finished.headers.get('location'), accepted ? '/jobs/fixture-42' : null);
  }
  assert.deepEqual(writes, [202, 503]);
});
