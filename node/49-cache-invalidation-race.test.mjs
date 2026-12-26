// Run: node --test node/49-cache-invalidation-race.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Process-local cache: invalidation detaches the previous generation. A read
// already underway can return its old snapshot, but cannot repopulate the cache.
function cache(load) {
  const entries = new Map();
  return {
    get(key) {
      let entry = entries.get(key);
      if (!entry) {
        entry = {};
        entries.set(key, entry);
        entry.promise = Promise.resolve().then(() => load(key)).catch(error => {
          if (entries.get(key) === entry) entries.delete(key);
          throw error;
        });
      }
      return entry.promise;
    },
    invalidate(key) { entries.delete(key); },
  };
}

test('old load completing late cannot replace the fresh generation', async () => {
  const old = Promise.withResolvers(), fresh = Promise.withResolvers();
  const loads = [old, fresh];
  const c = cache(() => loads.shift().promise);
  const staleRead = c.get('catalog');
  assert.equal(c.get('catalog'), staleRead);
  c.invalidate('catalog');
  const newRead = c.get('catalog');
  fresh.resolve('new');
  assert.equal(await newRead, 'new');
  old.resolve('old');
  assert.equal(await staleRead, 'old');
  assert.equal(c.get('catalog'), newRead);
  assert.equal(await c.get('catalog'), 'new');
});

test('old rejection cannot delete fresh entry; current rejection allows retry', async () => {
  const old = Promise.withResolvers();
  let calls = 0;
  const c = cache(() => {
    calls++;
    if (calls === 1) return old.promise;
    if (calls === 3) throw Error('transient');
    return 'fresh';
  });
  const stale = c.get('a');
  const failed = assert.rejects(stale, /old/);
  c.invalidate('a');
  const current = c.get('a');
  assert.equal(await current, 'fresh');
  old.reject(Error('old'));
  await failed;
  assert.equal(c.get('a'), current);
  await assert.rejects(c.get('b'), /transient/);
  assert.equal(await c.get('b'), 'fresh');
  assert.equal(calls, 4);
});
