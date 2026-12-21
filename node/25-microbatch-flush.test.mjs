// Run: node --test node/25-microbatch-flush.test.mjs
// Call tick on a monotonic clock even when the producer has no new items.
import assert from 'node:assert/strict';
import { test } from 'node:test';

function batcher({ maxItems, maxAgeMs, publish }) {
  let buffer = [], oldest;
  function flush() {
    if (!buffer.length) return;
    publish(buffer.slice());
    buffer = [];
    oldest = undefined;
  }
  function tick(now) {
    if (buffer.length && now - oldest >= maxAgeMs) flush();
  }
  return {
    add(item, now) {
      tick(now);
      if (!buffer.length) oldest = now;
      buffer.push(item);
      if (buffer.length === maxItems) flush();
    },
    tick,
    close: flush,
  };
}

test('later items do not reset the age of the oldest item', () => {
  const published = [];
  const b = batcher({ maxItems: 3, maxAgeMs: 100, publish: group => published.push(group) });
  b.add('a', 0); b.add('b', 99); b.tick(99);
  assert.deepEqual(published, []);
  b.tick(100);
  assert.deepEqual(published, [['a', 'b']]);
  b.tick(200);
  assert.deepEqual(published, [['a', 'b']]);
});
test('a due batch flushes before a boundary arrival; full and final batches flush once', () => {
  const published = [];
  const b = batcher({ maxItems: 2, maxAgeMs: 10, publish: group => published.push(group) });
  b.add('a', 0); b.add('b', 10); b.add('c', 11); b.add('d', 12);
  b.close(); b.close();
  assert.deepEqual(published, [['a'], ['b', 'c'], ['d']]);
});
