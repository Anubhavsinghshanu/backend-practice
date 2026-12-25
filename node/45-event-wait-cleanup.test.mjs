// Run: node --test node/45-event-wait-cleanup.test.mjs
// Register all event waits before starting a producer that can emit synchronously.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';

async function awaitTwo(emitter, start, parentSignal) {
  const controller = new AbortController();
  const signal = parentSignal
    ? AbortSignal.any([parentSignal, controller.signal]) : controller.signal;
  signal.throwIfAborted();
  const ready = once(emitter, 'ready', { signal });
  const result = once(emitter, 'result', { signal });
  const both = Promise.all([ready, result]);
  // Observe rejection even if start itself throws before we await both.
  both.catch(() => {});
  try {
    start();
    return await both;
  } finally {
    controller.abort();
  }
}

test('synchronous producer cannot race past the second wait', async () => {
  const emitter = new EventEmitter();
  assert.deepEqual(await awaitTwo(emitter, () => {
    emitter.emit('ready', 'worker');
    emitter.emit('result', 42);
  }), [['worker'], [42]]);
  assert.equal(emitter.eventNames().length, 0);
});

test('producer failure and parent cancellation both remove listeners', async () => {
  const emitter = new EventEmitter();
  await assert.rejects(awaitTwo(emitter, () => { throw new Error('start failed'); }), /start failed/);
  assert.equal(emitter.eventNames().length, 0);
  const parent = new AbortController();
  const result = awaitTwo(emitter, () => emitter.emit('ready'), parent.signal);
  parent.abort();
  await assert.rejects(result, { name: 'AbortError' });
  assert.equal(emitter.eventNames().length, 0);
  await assert.rejects(awaitTwo(emitter, () => assert.fail('already cancelled'), parent.signal));
});
