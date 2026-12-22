// Run: node --test node/30-contiguous-checkpoint.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

// Offsets are contiguous integers. Remember completed work above a gap, but
// advance the durable checkpoint only across the contiguous completed prefix.
function checkpoint(start) {
  let through = start;
  const completed = new Set();
  return {
    complete(offset) {
      if (!Number.isSafeInteger(offset)) throw new TypeError('invalid offset');
      if (offset > through) completed.add(offset);
      while (completed.delete(through + 1)) through++;
      return through;
    },
  };
}

test('out-of-order acknowledgments never jump a gap', () => {
  const c = checkpoint(40);
  assert.equal(c.complete(43), 40);
  assert.equal(c.complete(42), 40);
  assert.equal(c.complete(42), 40);
  assert.equal(c.complete(41), 43);
  assert.equal(c.complete(40), 43);
  assert.equal(c.complete(44), 44);
});

test('invalid offsets cannot advance the checkpoint', () => {
  const c = checkpoint(8);
  assert.throws(() => c.complete(9.5), /invalid offset/);
  assert.equal(c.complete(10), 8);
  assert.equal(c.complete(9), 10);
});
