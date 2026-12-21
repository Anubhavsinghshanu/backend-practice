// Run: node --test node/22-retry-elapsed-budget.test.mjs
// This limits when attempts start. It does not cancel an in-flight operation.
import assert from 'node:assert/strict';
import { test } from 'node:test';

async function retryWithin(run, { now, sleep, budgetMs, delayMs }) {
  const deadline = now() + budgetMs;
  for (;;) {
    try { return await run(); }
    catch (error) {
      if (error?.retryable !== true || now() + delayMs >= deadline) throw error;
      await sleep(delayMs);
      // A timer may fire late if the event loop was busy.
      if (now() >= deadline) throw error;
    }
  }
}

test('attempt duration counts against the budget, not just sleeps', async () => {
  let time = 0, attempts = 0;
  const waits = [];
  const error = Object.assign(new Error('temporary'), { retryable: true });
  await assert.rejects(retryWithin(() => { attempts++; time += 30; throw error; }, {
    now: () => time, budgetMs: 90, delayMs: 20,
    sleep: ms => { waits.push(ms); time += ms; },
  }), e => e === error);
  assert.equal(attempts, 2);
  assert.deepEqual(waits, [20]);
});
test('a delayed timer cannot start a retry after the deadline', async () => {
  let time = 0, attempts = 0;
  const error = Object.assign(new Error('temporary'), { retryable: true });
  await assert.rejects(retryWithin(() => { attempts++; throw error; }, {
    now: () => time, budgetMs: 50, delayMs: 20, sleep: () => { time = 51; },
  }), e => e === error);
  assert.equal(attempts, 1);
});
test('a later attempt can succeed while the budget remains open', async () => {
  let time = 0, attempts = 0;
  const result = await retryWithin(() => {
    if (++attempts === 1) throw Object.assign(new Error('temporary'), { retryable: true });
    return 'done';
  }, { now: () => time, budgetMs: 50, delayMs: 20, sleep: ms => { time += ms; } });
  assert.equal(result, 'done');
  assert.equal(attempts, 2);
});
