// Run: node --test node/58-replay-event-window.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// A small bounded event log for reconnecting consumers. A stale resume
// cursor cannot be silently advanced; the client needs a fresh snapshot.
function eventLog(capacity) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError('capacity');
  let last = 0;
  const events = [];
  return {
    append(data) {
      if (last === Number.MAX_SAFE_INTEGER) throw new RangeError('event ID exhausted');
      events.push({ id: ++last, data });
      if (events.length > capacity) events.shift();
      return last;
    },
    after(id) {
      if (!Number.isSafeInteger(id) || id < 0 || id > last) throw new RangeError('cursor');
      if (events.length && id < events[0].id - 1) return { resync: true, events: [] };
      return { resync: false, events: events.filter(e => e.id > id).map(e => ({ ...e })) };
    },
  };
}
test('resume delivers only unseen events in order', () => {
  const log = eventLog(3);
  ['a', 'b', 'c'].forEach(x => log.append(x));
  assert.deepEqual(log.after(1), { resync: false, events: [{ id: 2, data: 'b' }, { id: 3, data: 'c' }] });
  assert.deepEqual(log.after(3), { resync: false, events: [] });
});
test('expired IDs require a snapshot while the retention boundary is valid', () => {
  const log = eventLog(2);
  ['a', 'b', 'c'].forEach(x => log.append(x));
  assert.deepEqual(log.after(0), { resync: true, events: [] });
  assert.deepEqual(log.after(1).events.map(e => e.id), [2, 3]);
  assert.throws(() => log.after(4), /cursor/);
});
