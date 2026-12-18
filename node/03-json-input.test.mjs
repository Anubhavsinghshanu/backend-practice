// Run: node --test node/03-json-input.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

function readOrder(body) {
  let value;
  try { value = JSON.parse(body); } catch { return { status: 400, code: 'invalid_json' }; }
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      typeof value.sku !== 'string' || !value.sku.trim() ||
      !Number.isInteger(value.quantity) || value.quantity < 1 || value.quantity > 99) {
    return { status: 422, code: 'invalid_order' };
  }
  return { status: 201, order: { sku: value.sku.trim(), quantity: value.quantity } };
}

test('syntax failures and semantic failures are different', () => {
  assert.deepEqual(readOrder('{'), { status: 400, code: 'invalid_json' });
  for (const body of ['null', '[]', '{"sku":"A","quantity":"2"}', '{"sku":" ","quantity":2}']) {
    assert.deepEqual(readOrder(body), { status: 422, code: 'invalid_order' });
  }
});
test('return only normalized order fields', () => {
  assert.deepEqual(readOrder('{"sku":" A ","quantity":2,"extra":true}'), {
    status: 201, order: { sku: 'A', quantity: 2 }
  });
});
