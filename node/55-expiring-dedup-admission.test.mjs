// Run: node --test node/55-expiring-dedup-admission.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// In-memory admission gate, not durable processing/idempotency. Use a monotonic
// clock. If all slots are live, backpressure instead of forgetting an accepted ID.
function dedupGate({ capacity, ttl, now }) {
  if (!Number.isSafeInteger(capacity) || capacity < 1 || !Number.isFinite(ttl) || ttl <= 0)
    throw new RangeError('invalid bounds');
  const live = new Map();
  return id => {
    const time = now();
    for (const [key, expiry] of live) if (expiry <= time) live.delete(key);
    if (live.has(id)) return 'duplicate';
    if (live.size === capacity) return 'full';
    live.set(id, time + ttl);
    return 'accepted';
  };
}
test('full gate retains live keys and does not evict for a new key', () => {
  let time = 0;
  const admit = dedupGate({ capacity: 2, ttl: 10, now: () => time });
  assert.equal(admit('a'), 'accepted');
  time = 5;
  assert.equal(admit('b'), 'accepted');
  assert.equal(admit('c'), 'full');
  assert.equal(admit('a'), 'duplicate');
  time = 10;
  assert.equal(admit('c'), 'accepted');
  assert.equal(admit('a'), 'full');
  assert.equal(admit('b'), 'duplicate');
});
test('duplicates never extend the admission window', () => {
  let time = 0;
  const admit = dedupGate({ capacity: 1, ttl: 10, now: () => time });
  assert.equal(admit('a'), 'accepted');
  time = 9;
  assert.equal(admit('a'), 'duplicate');
  time = 10;
  assert.equal(admit('a'), 'accepted');
});
