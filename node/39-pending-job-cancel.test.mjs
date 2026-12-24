// Run: node --test node/39-pending-job-cancel.test.mjs
// In-memory model: cancelling pending work never implies an active job stopped.
// The fixture starts with unique job IDs; it does not model concurrent claim races.
import test from 'node:test';
import assert from 'node:assert/strict';

function makeQueue(ids) {
  const pending = [...ids];
  const running = new Set();
  const cancelled = new Set();
  return {
    take() {
      const id = pending.shift();
      if (id !== undefined) running.add(id);
      return id;
    },
    cancel(id) {
      if (running.has(id)) return 'already-running';
      if (cancelled.has(id)) return 'cancelled';
      const index = pending.indexOf(id);
      if (index < 0) return 'not-found';
      pending.splice(index, 1);
      cancelled.add(id);
      return 'cancelled';
    }
  };
}

test('cancel removes only the selected pending job and remains idempotent', () => {
  const queue = makeQueue(['a','b','c']);
  assert.equal(queue.cancel('b'), 'cancelled');
  assert.equal(queue.cancel('b'), 'cancelled');
  assert.equal(queue.cancel('z'), 'not-found');
  assert.equal(queue.take(), 'a');
  assert.equal(queue.cancel('a'), 'already-running');
  assert.equal(queue.take(), 'c');
  assert.equal(queue.take(), undefined);
});
