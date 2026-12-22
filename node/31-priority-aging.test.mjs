// Run: node --test node/31-priority-aging.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

// Scores are recomputed at dispatch. Raising priority does not make future work eligible.
function choose(queued, now, agingMs) {
  const score = job => job.priority + Math.floor((now - job.readyAt) / agingMs);
  return queued.filter(job => job.readyAt <= now).sort((a, b) =>
    score(b) - score(a) || a.readyAt - b.readyAt || a.seq - b.seq
  )[0]?.id;
}

test('older work can catch up with a newly eligible high-priority job', () => {
  const jobs = [
    { id: 'fresh', readyAt: 29, priority: 3, seq: 9 },
    { id: 'old', readyAt: 0, priority: 0, seq: 1 },
    { id: 'later', readyAt: 100, priority: 100, seq: 10 },
  ];
  assert.equal(choose(jobs, 29, 10), 'fresh');
  assert.equal(choose(jobs, 30, 10), 'old');
  assert.equal(choose(jobs.slice(2), 30, 10), undefined);
  assert.equal(jobs[0].id, 'fresh');
});

test('equal age and score use unique enqueue sequence as the tie break', () => {
  const jobs = [
    { id: 'second', readyAt: 4, priority: 2, seq: 2 },
    { id: 'first', readyAt: 4, priority: 2, seq: 1 },
  ];
  assert.equal(choose(jobs, 4, 10), 'first');
});
