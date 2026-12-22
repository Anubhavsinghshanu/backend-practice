// Run: node --test node/29-latency-histogram.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

// Keep disjoint counts while observing; export cumulative counts and an overflow bucket.
function histogram(bounds) {
  const limits = [...bounds];
  if (limits.some((b, i) => !Number.isFinite(b) || b < 0 || (i && b <= limits[i - 1]))) {
    throw new TypeError('invalid bucket bounds');
  }
  const bins = Array(limits.length + 1).fill(0);
  let sum = 0;
  return {
    observe(ms) {
      if (!Number.isFinite(ms) || ms < 0) throw new TypeError('invalid latency');
      const idx = limits.findIndex(upper => ms <= upper);
      bins[idx < 0 ? limits.length : idx]++;
      sum += ms;
    },
    snapshot() {
      let count = 0;
      const buckets = [...limits, Infinity].map((le, i) => ({ le, count: count += bins[i] }));
      return { buckets, count, sum };
    },
  };
}

test('inclusive boundaries and overflow preserve cumulative totals', () => {
  const h = histogram([5, 25]);
  for (const ms of [0, 5, 6, 25, 26]) h.observe(ms);
  assert.deepEqual(h.snapshot(), {
    buckets: [{ le: 5, count: 2 }, { le: 25, count: 4 }, { le: Infinity, count: 5 }],
    count: 5, sum: 62,
  });
});

test('invalid observations do not modify counts or sum', () => {
  assert.throws(() => histogram([5, 5]), /bucket bounds/);
  const h = histogram([]);
  assert.throws(() => h.observe(NaN), /invalid latency/);
  assert.throws(() => h.observe(-1), /invalid latency/);
  assert.deepEqual(h.snapshot(), { buckets: [{ le: Infinity, count: 0 }], count: 0, sum: 0 });
});
