// Run: node --test node/05-idempotent-order.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

function orders() {
  const entries = new Map();
  return (key, sku, quantity) => {
    const existing = entries.get(key);
    if (existing) {
      if (existing.sku !== sku || existing.quantity !== quantity) return { status: 409 };
      return { status: 200, order: { ...existing } };
    }
    const order = { id: entries.size + 1, sku, quantity };
    entries.set(key, order);
    return { status: 201, order: { ...order } };
  };
}

test('retries return the same order and changed payload conflicts', () => {
  const create = orders();
  const first = create('request-1', 'A', 2);
  assert.equal(first.status, 201);
  assert.deepEqual(create('request-1', 'A', 2), { status: 200, order: first.order });
  assert.deepEqual(create('request-1', 'A', 3), { status: 409 });
  assert.equal(create('request-2', 'A', 2).order.id, 2);
});
// In-memory example only. Distributed deployments need durable, atomic key storage.
