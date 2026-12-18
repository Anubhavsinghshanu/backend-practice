// Run: node --test node/09-fifo.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

function ready(jobs, now) {
  return jobs.filter(job => job.notBefore <= now)
    .sort((a, b) => a.notBefore - b.notBefore || a.sequence - b.sequence);
}

test('do not consume future jobs; break deadline ties by insertion order', () => {
  const jobs = [
    { id: 'future', sequence: 1, notBefore: 1001 },
    { id: 'tie-later', sequence: 3, notBefore: 1000 },
    { id: 'tie-first', sequence: 2, notBefore: 1000 },
    { id: 'overdue', sequence: 4, notBefore: 999 }
  ];
  assert.deepEqual(ready(jobs, 1000).map(x => x.id), ['overdue', 'tie-first', 'tie-later']);
  assert.equal(jobs[0].id, 'future');
});
