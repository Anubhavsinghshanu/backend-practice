// Run: node --test node/26-round-robin-tenants.test.mjs
// Small in-memory teaching scheduler, not a production broker.
import assert from 'node:assert/strict';
import { test } from 'node:test';

function scheduler() {
  const byTenant = new Map();
  return {
    enqueue(tenant, jobId) {
      if (!byTenant.has(tenant)) byTenant.set(tenant, []);
      byTenant.get(tenant).push(jobId);
    },
    next() {
      const entry = byTenant.entries().next();
      if (entry.done) return undefined;
      const [tenant, pending] = entry.value;
      const jobId = pending.shift();
      byTenant.delete(tenant);
      if (pending.length) byTenant.set(tenant, pending);
      return [tenant, jobId];
    },
  };
}

test('a busy tenant does not consume all slots ahead of smaller tenants', () => {
  const queue = scheduler();
  for (const [t, id] of [['a', 1], ['a', 2], ['a', 3], ['b', 7], ['c', 9], ['b', 8]]) {
    queue.enqueue(t, id);
  }
  assert.deepEqual(Array.from({ length: 6 }, () => queue.next()),
    [['a', 1], ['b', 7], ['c', 9], ['a', 2], ['b', 8], ['a', 3]]);
  assert.equal(queue.next(), undefined);
});

test('a returning tenant joins at the back after its prior queue drained', () => {
  const queue = scheduler();
  queue.enqueue('a', 1); queue.enqueue('b', 2);
  assert.deepEqual(queue.next(), ['a', 1]);
  queue.enqueue('a', 3);
  assert.deepEqual(queue.next(), ['b', 2]);
  assert.deepEqual(queue.next(), ['a', 3]);
});
