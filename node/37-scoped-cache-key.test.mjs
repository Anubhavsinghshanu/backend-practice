// Run: node --test node/37-scoped-cache-key.test.mjs
// Cache private representations only within an explicit authenticated scope.
import test from 'node:test';
import assert from 'node:assert/strict';

function keyFor({ tenant, principal, resource, language }) {
  if (![tenant, principal, resource, language].every(v => typeof v === 'string' && v.length))
    throw new TypeError('complete cache scope required');
  return JSON.stringify([tenant, principal, resource, language]);
}

test('resource representations are isolated by tenant, principal and language', () => {
  const original = { tenant: 't1', principal: 'u1', resource: '/report', language: 'en' };
  const cache = new Map([[keyFor(original), 'private report']]);
  assert.equal(cache.get(keyFor({ ...original })), 'private report');
  for (const change of [{tenant:'t2'}, {principal:'u2'}, {language:'fr'}, {resource:'/other'}]) {
    assert.equal(cache.get(keyFor({ ...original, ...change })), undefined);
  }
  assert.throws(() => keyFor({ ...original, principal: undefined }), /scope/);
});

test('structured keys cannot collide through delimiter-bearing identifiers', () => {
  const base = { resource: '/report', language: 'en' };
  assert.notEqual(keyFor({...base, tenant:'a:b', principal:'c'}),
    keyFor({...base, tenant:'a', principal:'b:c'}));
});
