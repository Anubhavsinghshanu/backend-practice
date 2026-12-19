// Run: node --test node/14-worker-drain.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
async function processBatch(jobs, concurrency, run, onStop) {
  let next = 0;
  let failure;
  let stopped = false;
  const results = [];
  async function work() {
    while (!stopped && next < jobs.length) {
      const i = next++;
      try { results[i] = await run(jobs[i]); }
      catch (error) {
        if (!stopped) {
          failure = error;
          stopped = true;
          onStop();
        }
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, work));
  if (stopped) throw failure;
  return results;
}

test('failure waits for work already claimed and never starts the next job', async () => {
  const busy = Promise.withResolvers();
  const stop = Promise.withResolvers();
  const boom = new Error('first failure');
  const started = [];
  let settled = false;
  const result = processBatch([1, 2, 3], 2, async id => {
    started.push(id);
    if (id === 1) throw boom;
    if (id === 2) await busy.promise;
    return id;
  }, stop.resolve);
  const rejection = assert.rejects(result, err => err === boom);
  result.then(() => { settled = true; }, () => { settled = true; });
  await stop.promise;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  assert.deepEqual(started, [1, 2]);
  busy.resolve();
  await rejection;
  assert.deepEqual(started, [1, 2]);
});
