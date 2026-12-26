// Run: node --test node/50-per-key-serial.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Single-process ordering for related updates; different keys may run together.
// The caller sees its rejection, but the next queued update still starts.
function serializeByKey() {
  const tails = new Map();
  return {
    run(key, task) {
      const previous = tails.get(key) ?? Promise.resolve();
      const result = previous.then(task);
      const tail = result.then(() => {}, () => {});
      tails.set(key, tail);
      tail.then(() => { if (tails.get(key) === tail) tails.delete(key); });
      return result;
    },
    size() { return tails.size; },
  };
}

test('keys are independent while failures do not poison later same-key updates', async () => {
  const pool = serializeByKey(), gate = Promise.withResolvers();
  const entered = Promise.withResolvers();
  const order = [];
  const first = pool.run('A', async () => {
    order.push('A1'); entered.resolve(); await gate.promise; throw Error('failed');
  });
  const failure = assert.rejects(first, /failed/);
  const second = pool.run('A', () => { order.push('A2'); return 'second'; });
  await entered.promise;
  assert.equal(await pool.run('B', () => { order.push('B'); return 'other'; }), 'other');
  assert.deepEqual(order, ['A1', 'B']);
  gate.resolve();
  await failure;
  assert.equal(await second, 'second');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(order, ['A1', 'B', 'A2']);
  assert.equal(pool.size(), 0);
});
