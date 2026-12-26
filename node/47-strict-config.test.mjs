// Run: node --test node/47-strict-config.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Parse an injected environment rather than mutating process.env. Only omitted
// values get defaults. Reject malformed and out-of-range values at startup.
function settings(env) {
  const enabled = env.WORKER_ENABLED ?? 'false';
  if (enabled !== 'true' && enabled !== 'false') throw new Error('WORKER_ENABLED');
  const raw = env.WORKER_SLOTS ?? '4';
  if (!/^[1-9][0-9]*$/.test(raw) || Number(raw) > 64) throw new Error('WORKER_SLOTS');
  return { enabled: enabled === 'true', slots: Number(raw) };
}

test('omitted values default, and the string false is not truthy configuration', () => {
  assert.deepEqual(settings({}), { enabled: false, slots: 4 });
  assert.deepEqual(settings({ WORKER_ENABLED: 'false', WORKER_SLOTS: '1' }),
    { enabled: false, slots: 1 });
  assert.deepEqual(settings({ WORKER_ENABLED: 'true', WORKER_SLOTS: '64' }),
    { enabled: true, slots: 64 });
});

test('empty, loose numeric and misleading boolean inputs fail startup', () => {
  for (const raw of ['', '0', '65', '1e1', '3.5', '2x', ' 2', '01', '999999999999999999999']) {
    assert.throws(() => settings({ WORKER_SLOTS: raw }), /WORKER_SLOTS/);
  }
  for (const raw of ['', '1', 'yes', 'False', 'false ']) {
    assert.throws(() => settings({ WORKER_ENABLED: raw }), /WORKER_ENABLED/);
  }
});
