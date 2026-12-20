// Run: node --test node/18-deadline.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
async function withinDeadline(run, schedule) {
  const ctl = new AbortController();
  const cancelTimer = schedule(() => ctl.abort(new Error('deadline exceeded')));
  try { return await run(ctl.signal); } finally { cancelTimer(); }
}
test('deadline reaches the in-flight operation and timer cleanup happens on both paths', async () => {
  let expire;
  let cleaned = 0;
  const schedule = cb => { expire = cb; return () => { cleaned++; }; };
  assert.equal(await withinDeadline(async signal => {
    assert.equal(signal.aborted, false);
    return 'cached';
  }, schedule), 'cached');
  assert.equal(cleaned, 1);
  const result = withinDeadline(signal => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }), schedule);
  const check = assert.rejects(result, /deadline exceeded/);
  expire();
  await check;
  assert.equal(cleaned, 2);
});
