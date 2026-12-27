// Run: node --test node/56-anchored-schedule.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// A skip-missed schedule: return the first anchored slot strictly after now.
// Integer milliseconds; never derive cadence from how long the last run took.
function nextSlot(anchor, interval, now) {
  if (![anchor, interval, now].every(Number.isSafeInteger) || interval <= 0)
    throw new RangeError('invalid schedule');
  if (now < anchor) return anchor;
  const a = BigInt(anchor), step = BigInt(interval), current = BigInt(now);
  const next = a + ((current - a) / step + 1n) * step;
  if (next > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('schedule overflow');
  return Number(next);
}
test('slow runs skip elapsed slots without moving the original cadence', () => {
  assert.equal(nextSlot(1000, 100, 999), 1000);
  assert.equal(nextSlot(1000, 100, 1000), 1100);
  assert.equal(nextSlot(1000, 100, 1375), 1400);
  assert.equal(nextSlot(1000, 100, 1400), 1500);
});
test('reject invalid intervals and unrepresentable future timestamps', () => {
  assert.throws(() => nextSlot(0, 0, 5), /invalid schedule/);
  assert.throws(() => nextSlot(0, 0.5, 5), /invalid schedule/);
  assert.throws(() => nextSlot(0, 1, Number.MAX_SAFE_INTEGER), /overflow/);
});
