// Run: node --test node/40-resource-cleanup.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Register cleanup immediately after acquisition; release in reverse order.
async function withResources(work) {
  const cleanups = [];
  const failures = [];
  let result;
  try { result = await work(cleanup => cleanups.push(cleanup)); }
  catch (error) { failures.push(error); }
  while (cleanups.length) {
    try { await cleanups.pop()(); }
    catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'operation and cleanup failures');
  return result;
}

test('failure does not skip earlier acquired resources or hide the original cause', async () => {
  const order = [];
  const workError = new Error('query failed');
  const closeError = new Error('cursor close failed');
  await assert.rejects(withResources(async register => {
    register(async () => { order.push('connection'); });
    register(async () => { order.push('cursor'); throw closeError; });
    throw workError;
  }), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [workError, closeError]);
    return true;
  });
  assert.deepEqual(order, ['cursor','connection']);
});

test('successful work returns its result only after cleanup completes', async () => {
  let released = false;
  const result = await withResources(async register => {
    register(async () => { await Promise.resolve(); released = true; });
    return 42;
  });
  assert.equal(result, 42);
  assert.equal(released, true);
});
