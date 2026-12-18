// Run: node --test node/07-cursor.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

function after(items, cursor, size) {
  return items
    .filter(item => !cursor || item.at > cursor.at ||
      (item.at === cursor.at && item.id > cursor.id))
    .sort((a, b) => a.at - b.at || a.id - b.id)
    .slice(0, size);
}

test('the ID tie-breaker prevents omissions across adjacent pages', () => {
  const items = [{ id: 3, at: 9 }, { id: 1, at: 8 }, { id: 2, at: 8 }];
  const first = after(items, null, 1);
  const next = after(items, first.at(-1), 2);
  assert.deepEqual(first.map(x => x.id), [1]);
  assert.deepEqual(next.map(x => x.id), [2, 3]);
  assert.deepEqual(after(items, next.at(-1), 2), []);
});
// A database query needs the same composite filter and ORDER BY at, id.
