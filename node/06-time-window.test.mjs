// Run: node --test node/06-time-window.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

function inWindow(events, start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new RangeError('invalid window');
  }
  return events.filter(({ at }) => at >= start && at < end);
}

test('an event on the split belongs to exactly the next window', () => {
  const events = [{ id: 1, at: 10 }, { id: 2, at: 20 }, { id: 3, at: 30 }];
  assert.deepEqual(inWindow(events, 10, 20).map(e => e.id), [1]);
  assert.deepEqual(inWindow(events, 20, 30).map(e => e.id), [2]);
  assert.throws(() => inWindow(events, 20, 20), RangeError);
});
