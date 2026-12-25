// Run: node --test node/43-raw-message-signature.test.mjs
// Synthetic HMAC example: authenticates bytes, not freshness or delivery uniqueness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, timingSafeEqual } from 'node:crypto';

const key = 'synthetic-example-key';
const sign = raw => createHmac('sha256', key).update(raw).digest('hex');

function verify(raw, signature) {
  if (typeof signature !== 'string' || signature.length !== 64 || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return timingSafeEqual(Buffer.from(sign(raw), 'hex'), Buffer.from(signature, 'hex'));
}

test('authenticate the exact received bytes before decoding JSON', () => {
  const body = Buffer.from('{"event": "ready", "name": "café"}');
  const signature = sign(body);
  assert.equal(verify(body, signature), true);
  assert.equal(verify(Buffer.from(JSON.stringify(JSON.parse(body))), signature), false);
  assert.equal(verify(Buffer.from('{"event":"failed"}'), signature), false);
});

test('malformed signatures fail without a length exception', () => {
  const body = Buffer.from('example');
  for (const signature of [null, '', '0'.repeat(62), 'z'.repeat(64), '0'.repeat(64), sign(body) + '\n']) {
    assert.equal(verify(body, signature), false);
  }
});
