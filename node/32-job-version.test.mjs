// Run: node --test node/32-job-version.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Normalize supported wire versions at the worker boundary. Unknown versions
// must never reach the business handler; a durable queue should quarantine them.
function decode(envelope) {
  const { version, payload } = envelope;
  let reportId, format;
  if (version === 1) {
    reportId = payload?.id;
    format = 'csv';
  } else if (version === 2) {
    reportId = payload?.reportId;
    format = payload?.format;
  } else {
    throw new Error('unsupported version');
  }
  if (typeof reportId !== 'string' || !reportId.trim()
      || !['csv', 'json'].includes(format)) throw new Error('invalid payload');
  return { reportId, format };
}
test('old queued messages and current producer messages share a handler contract', () => {
  const old = { version: 1, payload: { id: 'r-7' } };
  const current = { version: 2, payload: { reportId: 'r-7', format: 'csv' } };
  assert.deepEqual(decode(old), decode(current));
  assert.deepEqual(old, { version: 1, payload: { id: 'r-7' } });
  assert.deepEqual(decode({ version: 2, payload: { reportId: 'r-8', format: 'json' } }),
    { reportId: 'r-8', format: 'json' });
});
test('unsupported versions and malformed supported payloads are rejected before dispatch', () => {
  assert.throws(() => decode({ version: 3, payload: { reportId: 'r-7' } }), /unsupported/);
  for (const payload of [null, { reportId: ' ', format: 'csv' }, { reportId: 'r-7', format: 'pdf' }]) {
    assert.throws(() => decode({ version: 2, payload }), /invalid payload/);
  }
});
