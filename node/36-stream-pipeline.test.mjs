// Run: node --test node/36-stream-pipeline.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

test('stream pipeline waits for the destination and preserves chunk order', async () => {
  const received = [];
  const gates = [Promise.withResolvers(), Promise.withResolvers()];
  const started = [Promise.withResolvers(), Promise.withResolvers()];
  const source = Readable.from(['a','b'], { highWaterMark: 1 });
  const sink = new Writable({
    highWaterMark: 1,
    write(chunk, encoding, callback) {
      const i = received.push(chunk.toString()) - 1;
      started[i].resolve();
      gates[i].promise.then(() => callback(), callback);
    },
  });
  let completed = false;
  const done = pipeline(source, sink).then(() => { completed = true; });
  await started[0].promise;
  assert.deepEqual(received, ['a']);
  assert.equal(completed, false);
  gates[0].resolve();
  await started[1].promise;
  assert.deepEqual(received, ['a','b']);
  assert.equal(completed, false);
  gates[1].resolve();
  await done;
  assert.equal(completed, true);
});
test('destination failure rejects the pipeline and destroys its source', async () => {
  const source = Readable.from(['a','b']);
  const sink = new Writable({ write(chunk, encoding, callback) { callback(Error('disk full')); } });
  await assert.rejects(pipeline(source, sink), /disk full/);
  assert.equal(source.destroyed, true);
  assert.equal(sink.destroyed, true);
});
