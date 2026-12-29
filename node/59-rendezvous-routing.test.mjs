// Run: node --test node/59-rendezvous-routing.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

// Equal-weight rendezvous hashing: choose the greatest score for key/node.
// JSON tuple prevents separator ambiguity. Sorting breaks
// a theoretical hash tie consistently regardless of member order.
function route(key, nodes) {
  const members = [...new Set(nodes)].sort();
  if (!members.length) throw new Error('no available nodes');
  let winner, highest;
  for (const node of members) {
    const score = createHash('sha256').update(JSON.stringify([key, node])).digest();
    if (!highest || Buffer.compare(score, highest) > 0) {
      winner = node; highest = score;
    }
  }
  return winner;
}
test('routing is stable under reordering and duplicate membership entries', () => {
  const keys = Array.from({ length: 80 }, (_, i) => `job:${i}`);
  for (const key of keys) {
    assert.equal(route(key, ['a', 'b', 'c']), route(key, ['c', 'b', 'a', 'b']));
  }
  assert.throws(() => route('anything', []), /no available nodes/);
});
test('adding a node moves keys only to that node; removing one only moves its keys', () => {
  const keys = Array.from({ length: 200 }, (_, i) => `tenant:${i}`);
  const initial = keys.map(k => route(k, ['a', 'b', 'c']));
  assert.ok(initial.includes('b'));
  let moved = 0;
  keys.forEach((key, i) => {
    const extra = route(key, ['a', 'b', 'c', 'd']);
    if (extra !== initial[i]) { assert.equal(extra, 'd'); moved++; }
    const reduced = route(key, ['a', 'c']);
    if (initial[i] !== 'b') assert.equal(reduced, initial[i]);
  });
  assert.ok(moved > 0);
});
