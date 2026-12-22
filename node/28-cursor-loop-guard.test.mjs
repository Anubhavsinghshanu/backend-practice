// Run: node --test node/28-cursor-loop-guard.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

async function* pages(fetchPage) {
  const visited = new Set();
  let cursor = null;
  do {
    if (visited.has(cursor)) throw new Error('cursor repeated');
    visited.add(cursor);
    const page = await fetchPage(cursor);
    yield page.items;
    cursor = page.next;
  } while (cursor !== null);
}

test('empty intermediate page and empty-string cursor do not end a scan', async () => {
  const map = new Map([
    [null, { items: ['first'], next: '' }],
    ['', { items: [], next: 'tail' }],
    ['tail', { items: ['last'], next: null }],
  ]);
  const result = [];
  for await (const items of pages(cursor => map.get(cursor))) result.push(...items);
  assert.deepEqual(result, ['first', 'last']);
});

test('longer cursor cycle is rejected before fetching a repeated page', async () => {
  const calls = [];
  const scan = pages(cursor => {
    calls.push(cursor);
    const next = new Map([[null, 'a'], ['a', 'b'], ['b', 'a']]).get(cursor);
    return { items: [], next };
  });
  await scan.next();
  await scan.next();
  await scan.next();
  await assert.rejects(scan.next(), /cursor repeated/);
  assert.deepEqual(calls, [null, 'a', 'b']);
});
