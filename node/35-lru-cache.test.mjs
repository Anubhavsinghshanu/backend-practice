// Run: node --test node/35-lru-cache.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// In-memory size-bounded TTL cache. Reads refresh recency, not expiry.
function cache({ capacity, ttl, now }) {
  if (!Number.isSafeInteger(capacity) || capacity < 1 || !Number.isFinite(ttl) || ttl <= 0)
    throw new RangeError('invalid cache limits');
  const entries = new Map();
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return { hit: false };
      entries.delete(key);
      if (now() >= entry.expires) return { hit: false };
      entries.set(key, entry);
      return { hit: true, value: entry.value };
    },
    set(key, value) {
      const time = now();
      for (const [k, entry] of entries) if (time >= entry.expires) entries.delete(k);
      entries.delete(key);
      entries.set(key, { value, expires: time + ttl });
      while (entries.size > capacity) entries.delete(entries.keys().next().value);
    },
  };
}
test('reads refresh recency and falsy values are valid cache hits', () => {
  let time = 0;
  const c = cache({ capacity: 2, ttl: 10, now: () => time });
  c.set('a', false);
  c.set('b', 'old');
  time = 5;
  assert.deepEqual(c.get('a'), { hit: true, value: false });
  c.set('c', 0);
  assert.deepEqual(c.get('b'), { hit: false });
  assert.deepEqual(c.get('c'), { hit: true, value: 0 });
  time = 10;
  assert.deepEqual(c.get('a'), { hit: false });
});
test('expired entries are removed before evicting still-live entries', () => {
  let time = 0;
  const c = cache({ capacity: 2, ttl: 10, now: () => time });
  c.set('old', 1);
  time = 5;
  c.set('live', 2);
  c.get('old');
  time = 10;
  c.set('new', 3);
  assert.deepEqual(c.get('old'), { hit: false });
  assert.deepEqual(c.get('live'), { hit: true, value: 2 });
  assert.deepEqual(c.get('new'), { hit: true, value: 3 });
});
