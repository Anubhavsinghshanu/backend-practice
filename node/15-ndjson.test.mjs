// Run: node --test node/15-ndjson.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';

async function* parseLines(stream) {
  const decoder = new StringDecoder('utf8');
  let tail = '';
  for await (const bytes of stream) {
    const lines = (tail + decoder.write(bytes)).split('\n');
    tail = lines.pop();
    for (const line of lines) if (line.trim()) yield JSON.parse(line);
  }
  tail += decoder.end();
  if (tail.trim()) yield JSON.parse(tail);
}

test('arbitrary splits preserve multibyte and final records', async () => {
  const input = Buffer.from('{"city":"Pūne"}\r\n\n{"count":2}');
  const chunks = Array.from(input, byte => Buffer.from([byte]));
  const output = [];
  for await (const record of parseLines(Readable.from(chunks))) output.push(record);
  assert.deepEqual(output, [{ city: 'Pūne' }, { count: 2 }]);
});

test('a truncated record fails instead of being silently dropped', async () => {
  await assert.rejects(async () => {
    for await (const record of parseLines(Readable.from([Buffer.from('{"city":')]))) void record;
  }, SyntaxError);
});
