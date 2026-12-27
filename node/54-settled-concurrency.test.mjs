// Run: node --test node/54-settled-concurrency.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Each independent task settles even if another fails. Preserve input order.
// Unlike fail-fast Promise.all, the promise resolves only after every task settles.
async function settledLimit(tasks, limit) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('invalid limit');
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      try { results[i] = { status: 'fulfilled', value: await tasks[i]() }; }
      catch (reason) { results[i] = { status: 'rejected', reason }; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(tasks.length, limit) }, worker));
  return results;
}
test('rejection releases a slot; independently successful tasks are retained', { timeout: 2000 }, async () => {
  const a = Promise.withResolvers(), b = Promise.withResolvers(), third = Promise.withResolvers();
  const err = Error('not available'), started = [];
  const pending = settledLimit([
    () => { started.push(0); return a.promise; },
    () => { started.push(1); return b.promise; },
    () => { started.push(2); third.resolve(); return 'third'; },
    () => { throw err; },
  ], 2);
  assert.deepEqual(started, [0,1]);
  b.reject(err);
  await third.promise;
  assert.deepEqual(started, [0,1,2]);
  a.resolve('first');
  assert.deepEqual(await pending, [
    { status: 'fulfilled', value: 'first' }, { status: 'rejected', reason: err },
    { status: 'fulfilled', value: 'third' }, { status: 'rejected', reason: err },
  ]);
});
test('empty work and invalid limits are explicit', async () => {
  assert.deepEqual(await settledLimit([], 3), []);
  await assert.rejects(settledLimit([], 0), /invalid limit/);
});
