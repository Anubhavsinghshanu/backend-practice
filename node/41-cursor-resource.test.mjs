// Run: node --test node/41-cursor-resource.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// A paged cursor owns a resource until the consumer finishes, breaks or errors.
async function* rows(open) {
  const cursor = await open();
  try {
    for (;;) {
      const page = await cursor.read();
      if (!page.length) return;
      yield* page;
    }
  } finally { await cursor.close(); }
}

test('early consumer exit closes the cursor without prefetching another page', async () => {
  let reads = 0, closes = 0;
  const open = async () => ({
    async read() { reads++; return [1,2]; },
    async close() { closes++; }
  });
  for await (const row of rows(open)) { assert.equal(row, 1); break; }
  assert.equal(reads, 1);
  assert.equal(closes, 1);
});

test('read failure also closes the cursor', async () => {
  let closes = 0;
  const open = async () => ({
    async read() { throw new Error('read failed'); },
    async close() { closes++; }
  });
  await assert.rejects(async () => { for await (const _ of rows(open)) {} }, /read failed/);
  assert.equal(closes, 1);
});

test('normal iteration yields the entire cursor and releases it at exhaustion', async () => {
  const pages = [[1,2],[3],[]];
  let closes = 0;
  const open = async () => ({
    async read() { return pages.shift(); },
    async close() { closes++; }
  });
  const seen = [];
  for await (const row of rows(open)) seen.push(row);
  assert.deepEqual(seen, [1,2,3]);
  assert.equal(pages.length, 0);
  assert.equal(closes, 1);
});
