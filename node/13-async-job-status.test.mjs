// Run: node --test node/13-async-job-status.test.mjs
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

test('queued, completed, failed and enqueue rejection are distinct', async t => {
  const jobs = new Map();
  let refuse = false;
  const queue = {
    add() {
      if (refuse) throw new Error('queue unavailable');
      const id = jobs.size + 1;
      jobs.set(id, 'queued');
      return id;
    },
    finish(id, ok) { jobs.set(id, ok ? 'completed' : 'failed'); },
  };
  const json = (res, status, payload, headers = {}) =>
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
      .end(JSON.stringify(payload));
  const base = await start(t, (req, res) => {
    if (req.method === 'POST' && req.url === '/exports') {
      try {
        const id = queue.add();
        const path = '/exports/' + id;
        return json(res, 202, { state: 'queued', status: path }, { Location: path });
      } catch { return json(res, 503, { error: 'queue unavailable' }); }
    }
    const match = /^\/exports\/([1-9][0-9]*)$/.exec(req.url);
    const state = req.method === 'GET' && match && jobs.get(Number(match[1]));
    return state ? json(res, 200, { state }) : json(res, 404, { error: 'not found' });
  });
  const submit = () => fetch(base + '/exports', { method: 'POST' });
  const first = await submit();
  assert.equal(first.status, 202);
  const path = first.headers.get('location');
  assert.deepEqual(await first.json(), { state: 'queued', status: path });
  const state = async location => (await (await fetch(base + location)).json()).state;
  assert.equal(await state(path), 'queued');
  const second = await submit();
  assert.equal(second.status, 202);
  const other = second.headers.get('location');
  await second.json();
  queue.finish(1, true);
  queue.finish(2, false);
  assert.equal(await state(path), 'completed');
  assert.equal(await state(other), 'failed');
  refuse = true;
  const failed = await submit();
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get('location'), null);
  assert.deepEqual(await failed.json(), { error: 'queue unavailable' });
  assert.equal(jobs.size, 2);
});
