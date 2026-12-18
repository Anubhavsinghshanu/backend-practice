// Run: node --test node/02-pagination.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

function page(requestUrl) {
  const params = new URL(requestUrl, 'http://localhost').searchParams;
  function get(key, fallback, min, max) {
    const values = params.getAll(key);
    if (!values.length) return fallback;
    if (values.length !== 1 || !/^\d+$/.test(values[0])) throw new RangeError(key);
    const value = Number(values[0]);
    if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError(key);
    return value;
  }
  return { limit: get('limit', 20, 1, 100), offset: get('offset', 0, 0, Number.MAX_SAFE_INTEGER) };
}

test('pagination defaults and explicit bounds', () => {
  assert.deepEqual(page('/items'), { limit: 20, offset: 0 });
  assert.deepEqual(page('/items?limit=100&offset=200'), { limit: 100, offset: 200 });
});
test('reject ambiguous, oversized and non-integer inputs', () => {
  for (const query of ['limit=0', 'limit=101', 'limit=2.5', 'limit=5&limit=6', 'offset=-1', 'offset=9007199254740992']) {
    assert.throws(() => page('/items?' + query), RangeError);
  }
});
