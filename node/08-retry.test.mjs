// Run: node --test node/08-retry.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

async function retry(run, { attempts, wait }) {
  if (!Number.isInteger(attempts) || attempts < 1) throw new RangeError('attempts must be a positive integer');
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try { return await run(); }
    catch (error) {
      if (error.transient !== true || attempt === attempts) throw error;
      await wait(100 * attempt);
    }
  }
}

test('transient failures are retried only as needed', async () => {
  let calls = 0;
  const waits = [];
  const result = await retry(() => {
    if (++calls < 3) throw Object.assign(new Error('busy'), { transient: true });
    return 'ready';
  }, { attempts: 3, wait: ms => waits.push(ms) });
  assert.equal(result, 'ready');
  assert.deepEqual(waits, [100, 200]);
});
test('permanent failures never wait or retry', async () => {
  await assert.rejects(retry(() => { throw new Error('bad input'); }, {
    attempts: 3, wait: () => assert.fail('unexpected wait')
  }), /bad input/);
});
