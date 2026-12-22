// Run: node --test node/27-partial-batch-ack.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

// Only explicit successes leave the pending batch. Omitted receipts are unknown.
async function sendPending(pending, deliver) {
  const sent = [...pending];
  const accepted = new Set(await deliver(sent));
  return sent.filter(id => !accepted.has(id));
}

test('retry sends failed and unknown items without resending an acknowledged item', async () => {
  const calls = [];
  const deliver = async ids => {
    calls.push(ids);
    return calls.length === 1 ? ['a', 'a', 'not-sent'] : ids;
  };
  let pending = await sendPending(['a', 'b', 'c'], deliver);
  assert.deepEqual(pending, ['b', 'c']);
  pending = await sendPending(pending, deliver);
  assert.deepEqual(pending, []);
  assert.deepEqual(calls, [['a', 'b', 'c'], ['b', 'c']]);
});

test('transport rejection leaves the caller holding the original batch', async () => {
  const pending = Object.freeze(['a', 'b']);
  await assert.rejects(sendPending(pending, async () => { throw new Error('no receipt'); }), /no receipt/);
  assert.deepEqual(pending, ['a', 'b']);
  // Delivery IDs must also be stable on the receiver; a lost receipt is not proof of non-delivery.
});
