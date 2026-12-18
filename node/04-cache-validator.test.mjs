// Run: node --test node/04-cache-validator.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createHash } from 'node:crypto';

function readCatalog(catalog, ifNoneMatch = '') {
  const body = JSON.stringify(catalog);
  const etag = '"' + createHash('sha256').update(body).digest('hex') + '"';
  // Exercise handles one tag or "*", not the full HTTP list grammar.
  if (ifNoneMatch === '*' || ifNoneMatch.replace(/^W\//, '') === etag) {
    return { status: 304, etag, body: '' };
  }
  return { status: 200, etag, body };
}

test('unchanged content can reuse a cached representation', () => {
  const first = readCatalog([{ sku: 'A' }]);
  assert.equal(first.status, 200);
  assert.deepEqual(JSON.parse(first.body), [{ sku: 'A' }]);
  assert.deepEqual(readCatalog([{ sku: 'A' }], 'W/' + first.etag), {
    status: 304, etag: first.etag, body: ''
  });
});
test('a changed representation returns a fresh body and tag', () => {
  const first = readCatalog([{ sku: 'A' }]);
  const next = readCatalog([{ sku: 'B' }], first.etag);
  assert.equal(next.status, 200);
  assert.notEqual(next.etag, first.etag);
});
