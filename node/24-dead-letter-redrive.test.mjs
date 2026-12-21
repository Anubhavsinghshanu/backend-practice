// Run: node --test node/24-dead-letter-redrive.test.mjs
// In-memory operator model. A persistent implementation needs one transaction.
import assert from 'node:assert/strict';
import { test } from 'node:test';

function redrive(deadLetters, replayBySource, sourceId) {
  if (replayBySource.has(sourceId)) return replayBySource.get(sourceId);
  const source = deadLetters.get(sourceId);
  if (!source) return undefined;
  const replay = {
    id: 'replay:' + sourceId, replayOf: sourceId, state: 'queued',
    attempts: 0, payload: structuredClone(source.payload),
  };
  replayBySource.set(sourceId, replay);
  return replay;
}

test('a repeated operator action creates only one new job and keeps failure history', () => {
  const source = { payload: { format: 'csv' }, attempts: 5, reason: 'worker offline' };
  const deadLetters = new Map([['report-4', source]]);
  const replays = new Map();
  const first = redrive(deadLetters, replays, 'report-4');
  assert.deepEqual(first, { id: 'replay:report-4', replayOf: 'report-4', state: 'queued',
    attempts: 0, payload: { format: 'csv' } });
  assert.equal(redrive(deadLetters, replays, 'report-4'), first);
  assert.equal(replays.size, 1);
  first.payload.format = 'xlsx';
  assert.deepEqual(deadLetters.get('report-4'),
    { payload: { format: 'csv' }, attempts: 5, reason: 'worker offline' });
});
test('a missing dead letter never creates a replay', () => {
  const replays = new Map();
  assert.equal(redrive(new Map(), replays, 'missing'), undefined);
  assert.equal(replays.size, 0);
});
