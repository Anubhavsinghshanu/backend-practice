// Run: node --test node/57-dependency-order.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Plan a workflow before dispatching any job: duplicate IDs, missing
// dependencies and cycles are errors. Ready jobs are visited in deterministic FIFO order.
function plan(jobs) {
  const byId = new Map();
  for (const job of jobs) {
    if (byId.has(job.id)) throw new Error('duplicate job');
    byId.set(job.id, job);
  }
  const edges = new Map(jobs.map(j => [j.id, []]));
  const pending = new Map();
  for (const { id, needs = [] } of jobs) {
    const unique = new Set(needs);
    for (const dep of unique) {
      if (!byId.has(dep)) throw new Error('missing dependency');
      edges.get(dep).push(id);
    }
    pending.set(id, unique.size);
  }
  const ready = jobs.filter(j => !pending.get(j.id)).map(j => j.id);
  const result = [];
  for (let i = 0; i < ready.length; i++) {
    const id = ready[i];
    result.push(id);
    for (const next of edges.get(id)) {
      pending.set(next, pending.get(next) - 1);
      if (!pending.get(next)) ready.push(next);
    }
  }
  if (result.length !== jobs.length) throw new Error('dependency cycle');
  return result;
}
test('shared dependencies run once and jobs appear after all prerequisites', () => {
  assert.deepEqual(plan([
    { id: 'send', needs: ['build', 'check'] },
    { id: 'build', needs: ['fetch'] },
    { id: 'check', needs: ['fetch', 'fetch'] },
    { id: 'fetch' }, { id: 'audit' },
  ]), ['fetch', 'audit', 'build', 'check', 'send']);
});
test('invalid graphs are rejected before any job is dispatched', () => {
  assert.throws(() => plan([{ id: 'a', needs: ['b'] }]), /missing/);
  assert.throws(() => plan([{ id: 'a' }, { id: 'a' }]), /duplicate/);
  assert.throws(() => plan([{ id: 'a', needs: ['b'] }, { id: 'b', needs: ['a'] }]), /cycle/);
});
