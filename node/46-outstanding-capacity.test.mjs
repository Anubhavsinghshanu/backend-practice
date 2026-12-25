// Run: node --test node/46-outstanding-capacity.test.mjs
// Single-process queue model: capacity counts pending AND active work.
import test from 'node:test';
import assert from 'node:assert/strict';

function boundedQueue(capacity) {
  const pending = [];
  const active = new Set();
  return {
    offer(payload) {
      if (pending.length + active.size >= capacity) return false;
      pending.push({ payload });
      return true;
    },
    take() {
      const entry = pending.shift();
      if (!entry) return;
      active.add(entry);
      return { payload: entry.payload, finish: () => active.delete(entry) };
    }
  };
}

test('claiming work does not free capacity; completion does', () => {
  const queue = boundedQueue(2);
  assert.equal(queue.offer('a'), true);
  assert.equal(queue.offer('b'), true);
  assert.equal(queue.offer('c'), false);
  const a = queue.take();
  assert.equal(a.payload, 'a');
  assert.equal(queue.offer('c'), false);
  assert.equal(a.finish(), true);
  assert.equal(queue.offer('c'), true);
  assert.equal(a.finish(), false);
  assert.equal(queue.offer('d'), false);
  const b = queue.take();
  const c = queue.take();
  assert.deepEqual([b.payload, c.payload], ['b', 'c']);
  assert.equal(queue.take(), undefined);
  assert.equal(queue.offer('d'), false);
  assert.equal(b.finish(), true);
  assert.equal(queue.offer('d'), true);
});
