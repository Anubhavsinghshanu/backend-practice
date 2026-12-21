// Run: node --test node/23-due-job-order.test.mjs
// Snapshot scheduler, not a claim protocol. Times are injected epoch milliseconds.
import assert from 'node:assert/strict';
import { test } from 'node:test';

function selectDue(jobs, now, limit) {
  return jobs.filter(j => j.state === 'queued' && j.runAt <= now)
    .sort((a, b) => a.runAt - b.runAt || a.sequence - b.sequence)
    .slice(0, limit).map(j => j.id);
}

const jobs = [
  { id: 'future', runAt: 101, sequence: 1, state: 'queued' },
  { id: 'second-at-boundary', runAt: 100, sequence: 8, state: 'queued' },
  { id: 'busy', runAt: 88, sequence: 3, state: 'running' },
  { id: 'oldest', runAt: 90, sequence: 7, state: 'queued' },
  { id: 'first-at-boundary', runAt: 100, sequence: 5, state: 'queued' },
];

test('includes the exact due boundary and breaks ties with enqueue order', () => {
  assert.deepEqual(selectDue(jobs, 100, 2), ['oldest', 'first-at-boundary']);
  assert.deepEqual(selectDue(jobs.toReversed(), 100, 20),
    ['oldest', 'first-at-boundary', 'second-at-boundary']);
});
test('a deferred job becomes eligible on the following tick without changing the input', () => {
  const snapshot = structuredClone(jobs);
  assert.deepEqual(selectDue(jobs, 89, 10), []);
  assert.equal(selectDue(jobs, 101, 10).at(-1), 'future');
  assert.deepEqual(jobs, snapshot);
});
