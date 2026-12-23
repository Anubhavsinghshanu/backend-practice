// Run: node --test node/33-circuit-breaker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Single process, one cooldown probe. Ignore stale in-flight completions after
// a state transition so an older success cannot close a newly opened circuit.
function breaker({ now, threshold, cooldown }) {
  let failures = 0, openedUntil = null, probing = false, generation = 0;
  function open() {
    openedUntil = now() + cooldown;
    probing = false;
    generation++;
  }
  return async run => {
    const probe = openedUntil !== null;
    if (probe && (now() < openedUntil || probing)) throw Error('circuit open');
    if (probe) probing = true;
    const epoch = generation;
    try {
      const value = await run();
      if (epoch === generation) {
        failures = 0;
        if (probe) {
          probing = false;
          openedUntil = null;
          generation++;
        }
      }
      return value;
    } catch (error) {
      if (epoch === generation && (probe || ++failures >= threshold)) open();
      throw error;
    }
  };
}
test('cooldown allows only one probe and a failed probe starts a fresh cooldown', async () => {
  let time = 0;
  const call = breaker({ now: () => time, threshold: 2, cooldown: 10 });
  const fail = () => { throw Error('dependency failed'); };
  await assert.rejects(call(fail), /dependency failed/);
  await assert.rejects(call(fail), /dependency failed/);
  await assert.rejects(call(() => assert.fail('must not run')), /circuit open/);
  time = 10;
  const gate = Promise.withResolvers();
  const pending = call(() => gate.promise);
  await assert.rejects(call(() => assert.fail('second probe')), /circuit open/);
  const failed = assert.rejects(pending, /still down/);
  gate.reject(Error('still down'));
  await failed;
  time = 19;
  await assert.rejects(call(() => assert.fail('too soon')), /circuit open/);
  time = 20;
  assert.equal(await call(() => 'ready'), 'ready');
  assert.equal(await call(() => 'normal'), 'normal');
});
test('success from a previous generation does not close an open circuit', async () => {
  const call = breaker({ now: () => 0, threshold: 1, cooldown: 10 });
  const gate = Promise.withResolvers();
  const old = call(() => gate.promise);
  await assert.rejects(call(() => { throw Error('failed'); }), /failed/);
  gate.resolve('late');
  assert.equal(await old, 'late');
  await assert.rejects(call(() => assert.fail('must stay open')), /circuit open/);
});
