// Run: node --test node/51-nonoverlapping-poll.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// External timer calls tick; skip overlapping ticks (no backlog). Stop refuses
// future work and waits for the running attempt. report must not throw.
function poller(run, report) {
  let running, stopped = false;
  return {
    tick() {
      if (stopped || running) return false;
      running = Promise.resolve().then(run).catch(report).finally(() => { running = undefined; });
      return true;
    },
    async idle() { await running; },
    async stop() { stopped = true; await running; },
  };
}

test('overlapping ticks skip, failed work is reported, then a later tick can run', async () => {
  const first = Promise.withResolvers(), errors = [];
  let calls = 0;
  const p = poller(() => ++calls === 1 ? first.promise : undefined, e => errors.push(e.message));
  assert.equal(p.tick(), true);
  assert.equal(p.tick(), false);
  first.reject(Error('temporary'));
  await p.idle();
  assert.deepEqual(errors, ['temporary']);
  assert.equal(p.tick(), true);
  await p.idle();
  assert.equal(calls, 2);
});

test('shutdown refuses new ticks and waits for in-flight work', async () => {
  const gate = Promise.withResolvers();
  const p = poller(() => gate.promise, assert.fail);
  p.tick();
  let stopped = false;
  const completion = p.stop().then(() => { stopped = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stopped, false);
  assert.equal(p.tick(), false);
  gate.resolve();
  await completion;
  assert.equal(stopped, true);
  assert.equal(p.tick(), false);
});
