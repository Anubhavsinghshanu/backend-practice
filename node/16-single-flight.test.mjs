// Run: node --test node/16-single-flight.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
function coalesce(load) {
  const pending = new Map();
  return key => {
    if (!pending.has(key)) {
      const request = Promise.resolve().then(() => load(key))
        .finally(() => pending.delete(key));
      pending.set(key, request);
    }
    return pending.get(key);
  };
}

test('per-key in-flight work is shared, including errors, and can then retry', async () => {
  let calls = 0;
  const gate = Promise.withResolvers();
  const start = coalesce(async key => {
    calls++;
    if (key === 'a' && calls === 1) return gate.promise;
    return key.toUpperCase();
  });
  const a = start('a');
  assert.equal(a, start('a'));
  assert.equal(await start('b'), 'B');
  assert.equal(calls, 2);
  const failed = assert.rejects(a, /temporary/);
  gate.reject(Error('temporary'));
  await failed;
  assert.equal(await start('a'), 'A');
  assert.equal(calls, 3);
});
