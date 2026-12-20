// Run: node --test node/21-retry-after.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
function retryAfter(value, epochMs) {
  if (value == null) return null;
  if (/^[0-9]+$/.test(value)) {
    const delay = 1000 * Number(value);
    return Number.isSafeInteger(delay) ? delay : null;
  }
  if (!/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [0-9]{2} [A-Z][a-z]{2} [0-9]{4} [0-9]{2}:[0-9]{2}:[0-9]{2} GMT$/.test(value)) return null;
  const ts = Date.parse(value);
  if (!Number.isFinite(ts) || new Date(ts).toUTCString() !== value) return null;
  return Math.max(0, ts - epochMs);
}

test('delta seconds and HTTP dates agree; invalid hints fall back to caller policy', () => {
  const now = Date.parse('2026-12-20T13:30:00Z');
  assert.equal(retryAfter('15', now), 15000);
  assert.equal(retryAfter('Sun, 20 Dec 2026 13:30:15 GMT', now), 15000);
  assert.equal(retryAfter('Sun, 20 Dec 2026 13:29:59 GMT', now), 0);
  for (const hint of [null, '-1', '1.2', '1e3', '99999999999999999999', 'Sun, 32 Dec 2026 13:30:15 GMT']) {
    assert.equal(retryAfter(hint, now), null);
  }
});
