// Run: node --test node/60-allowed-field-patch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Explicit schema-based patching: absent fields stay unchanged; null is
// different from omission. Reject unknown fields instead of mass assignment.
function patchProfile(current, changes) {
  if (!changes || Object.getPrototypeOf(changes) !== Object.prototype)
    throw new TypeError('expected plain object');
  const validate = {
    displayName: value => typeof value === 'string' && value.trim().length > 0,
    bio: value => value === null || typeof value === 'string',
    notifications: value => typeof value === 'boolean',
  };
  for (const key of Object.keys(changes)) {
    if (!Object.hasOwn(validate, key) || !validate[key](changes[key]))
      throw new TypeError(`invalid field: ${key}`);
  }
  return { ...current, ...changes };
}
test('false and null are real updates; omitted fields are preserved', () => {
  const current = { displayName: 'Dev', bio: 'old', notifications: true, role: 'user' };
  assert.deepEqual(patchProfile(current, { bio: null, notifications: false }),
    { ...current, bio: null, notifications: false });
  assert.equal(current.bio, 'old');
});
test('unknown fields, invalid values and prototype-shaped JSON keys are rejected', () => {
  const current = { displayName: 'Dev', role: 'user' };
  assert.throws(() => patchProfile(current, { role: 'admin' }), /invalid field/);
  assert.throws(() => patchProfile(current, { displayName: ' ' }), /invalid field/);
  assert.throws(() => patchProfile(current, JSON.parse('{"__proto__":{"role":"admin"}}')), /invalid field/);
  assert.equal(current.role, 'user');
});
