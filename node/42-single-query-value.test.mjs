// Run: node --test node/42-single-query-value.test.mjs
// Contract: a scalar filter occurs at most once and cannot be empty.
import test from 'node:test';
import assert from 'node:assert/strict';

function readStatus(url) {
  const values = new URL(url, 'http://localhost').searchParams.getAll('status');
  if (!values.length) return 'all';
  if (values.length !== 1 || !['queued', 'running', 'done'].includes(values[0])) {
    throw new Error('invalid status filter');
  }
  return values[0];
}

test('missing is different from empty or unsupported', () => {
  assert.equal(readStatus('/jobs'), 'all');
  assert.equal(readStatus('/jobs?status=%64one'), 'done');
  for (const url of ['/jobs?status=', '/jobs?status=unknown', '/jobs?status=done+']) {
    assert.throws(() => readStatus(url), /invalid status/);
  }
});

test('repeated scalar filters are rejected even when both values agree', () => {
  for (const url of ['/jobs?status=done&status=running', '/jobs?status=done&status=done',
    '/jobs?status=done&%73tatus=queued']) {
    assert.throws(() => readStatus(url), /invalid status/);
  }
});
