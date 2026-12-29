// Run: node --test node/61-batch-byte-budget.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Split an ordered set of JSON records into request bodies without exceeding
// a wire-byte or item limit. Count brackets, commas and UTF-8 bytes.
function jsonBatches(records, { maxBytes, maxItems }) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 2 ||
      !Number.isSafeInteger(maxItems) || maxItems < 1) throw new RangeError('invalid limits');
  const result = [];
  let batch = [], bytes = 2;
  for (const record of records) {
    const json = JSON.stringify(record);
    if (json === undefined) throw new TypeError('not serializable');
    const size = Buffer.byteLength(json);
    if (size + 2 > maxBytes) throw new RangeError('record too large');
    if (batch.length === maxItems || bytes + size + (batch.length ? 1 : 0) > maxBytes) {
      result.push(`[${batch.join(',')}]`);
      batch = []; bytes = 2;
    }
    bytes += size + (batch.length ? 1 : 0);
    batch.push(json);
  }
  if (batch.length) result.push(`[${batch.join(',')}]`);
  return result;
}
test('batches stay below both limits, preserve order and count Unicode bytes', () => {
  const records = ['a', '🧋', 'x', 'y', 'z'];
  const batches = jsonBatches(records, { maxBytes: 12, maxItems: 2 });
  assert.deepEqual(batches.flatMap(x => JSON.parse(x)), records);
  for (const body of batches) {
    assert.ok(Buffer.byteLength(body) <= 12);
    assert.ok(JSON.parse(body).length <= 2);
  }
});
test('exact boundaries work, empty input emits nothing, oversized records fail', () => {
  assert.deepEqual(jsonBatches(['ab'], { maxBytes: 6, maxItems: 1 }), ['["ab"]']);
  assert.deepEqual(jsonBatches([], { maxBytes: 2, maxItems: 1 }), []);
  assert.throws(() => jsonBatches(['🧋'], { maxBytes: 7, maxItems: 5 }), /record too large/);
  assert.throws(() => jsonBatches([undefined], { maxBytes: 20, maxItems: 5 }), /not serializable/);
});
