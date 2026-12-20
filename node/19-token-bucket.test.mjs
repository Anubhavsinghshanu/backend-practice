// Run: node --test node/19-token-bucket.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
function buckets(clock, capacity, perSecond) {
  const clients = new Map();
  return key => {
    const now = clock();
    const b = clients.get(key) ?? { at: now, tokens: capacity };
    // Clamp backward clock movement so that it cannot add capacity twice.
    const at = Math.max(b.at, now);
    b.tokens = Math.min(capacity, b.tokens + (at - b.at) / 1000 * perSecond);
    b.at = at;
    clients.set(key, b);
    if (b.tokens < 1) return false;
    b.tokens--;
    return true;
  };
}
test('bursts are bounded, refill is fractional, and clients remain independent', () => {
  let now = 1000;
  const take = buckets(() => now, 2, 1);
  assert.deepEqual([take('a'), take('a'), take('a'), take('b')], [true, true, false, true]);
  now = 1500; assert.equal(take('a'), false);
  now = 1200; assert.equal(take('a'), false);
  now = 2000; assert.equal(take('a'), true);
  assert.equal(take('a'), false);
  now = 10000;
  assert.deepEqual([take('a'), take('a'), take('a')], [true, true, false]);
});
