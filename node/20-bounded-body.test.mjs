// Run: node --test node/20-bounded-body.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
async function readJson(stream, maxBytes) {
  let size = 0;
  const parts = [];
  for await (const bytes of stream) {
    size += bytes.length;
    if (size > maxBytes) throw Object.assign(new Error('body too large'), { statusCode: 413 });
    parts.push(bytes);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

test('the limit is based on UTF-8 bytes, not string length or chunk count', async () => {
  const bytes = Buffer.from('{"state":"नया"}');
  const input = () => Readable.from([bytes.subarray(0, 11), bytes.subarray(11)]);
  assert.deepEqual(await readJson(input(), bytes.length), { state: 'नया' });
  await assert.rejects(readJson(input(), bytes.length - 1), error => error.statusCode === 413);
  await assert.rejects(readJson(Readable.from([Buffer.from('{')]), bytes.length), SyntaxError);
});
