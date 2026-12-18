// Run: node --test node/10-concurrency-limit.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

async function mapLimit(tasks, slots) {
  if (!Number.isInteger(slots) || slots < 1) throw new RangeError('invalid concurrency');
  const result = Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const index = next++;
      result[index] = await tasks[index]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(slots, tasks.length) }, worker));
  return result;
}

test('only two tasks start until a slot is released; results keep input order', { timeout: 2000 }, async () => {
  const gates = Array.from({ length: 3 }, () => Promise.withResolvers());
  const started = [];
  const thirdStarted = Promise.withResolvers();
  const pending = mapLimit(gates.map(({ promise }, index) => async () => {
    started.push(index);
    if (index === 2) thirdStarted.resolve();
    return promise;
  }), 2);
  assert.deepEqual(started, [0, 1]);
  gates[1].resolve('second');
  await thirdStarted.promise;
  assert.deepEqual(started, [0, 1, 2]);
  gates[2].resolve('third');
  gates[0].resolve('first');
  assert.deepEqual(await pending, ['first', 'second', 'third']);
});
