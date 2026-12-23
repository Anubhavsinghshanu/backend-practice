// Run: node --test node/34-request-context.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';

test('async request context is isolated across interleaved handlers', async () => {
  const context = new AsyncLocalStorage();
  const logs = [];
  const record = message => logs.push([context.getStore()?.requestId, message]);
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const a = context.run({ requestId: 'r-a' }, async () => {
    record('start');
    await first.promise;
    await Promise.resolve();
    record('finish');
  });
  const b = context.run({ requestId: 'r-b' }, async () => {
    record('start');
    await second.promise;
    record('finish');
  });
  record('outside');
  second.resolve();
  await b;
  first.resolve();
  await a;
  record('outside again');
  assert.deepEqual(logs, [
    ['r-a','start'], ['r-b','start'], [undefined,'outside'],
    ['r-b','finish'], ['r-a','finish'], [undefined,'outside again'],
  ]);
  assert.equal(context.getStore(), undefined);
});
test('nested context restores its parent after an error', async () => {
  const context = new AsyncLocalStorage();
  await context.run({ requestId: 'parent' }, async () => {
    await assert.rejects(context.run({ requestId: 'child' }, async () => {
      await Promise.resolve();
      assert.equal(context.getStore().requestId, 'child');
      throw Error('child failed');
    }), /child failed/);
    assert.equal(context.getStore().requestId, 'parent');
  });
  assert.equal(context.getStore(), undefined);
});
