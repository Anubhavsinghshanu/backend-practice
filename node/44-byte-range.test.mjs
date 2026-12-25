// Run: node --test node/44-byte-range.test.mjs
// Single byte ranges only. Unsupported/malformed ranges fall back to the full body.
import test from 'node:test';
import assert from 'node:assert/strict';

function selectRange(body, header) {
  const full = () => ({ status: 200, body });
  const match = typeof header === 'string' && /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || match[0] !== header || (!match[1] && !match[2])) return full();
  const length = BigInt(body.length);
  const unsatisfiable = () => ({ status: 416, contentRange: `bytes */${length}` });
  let start, end;
  if (!match[1]) {
    const suffix = BigInt(match[2]);
    if (suffix === 0n || length === 0n) return unsatisfiable();
    start = suffix >= length ? 0n : length - suffix;
    end = length - 1n;
  } else {
    start = BigInt(match[1]);
    end = match[2] ? BigInt(match[2]) : length - 1n;
    if (match[2] && end < start) return full();
    if (start >= length) return unsatisfiable();
    if (end >= length) end = length - 1n;
  }
  return { status: 206, contentRange: `bytes ${start}-${end}/${length}`,
    body: body.subarray(Number(start), Number(end + 1n)) };
}

test('ranges are inclusive byte offsets, not character offsets', () => {
  const body = Buffer.from('AéZ');
  assert.deepEqual(selectRange(body, 'bytes=1-2'), {
    status: 206, contentRange: 'bytes 1-2/4', body: Buffer.from('é')
  });
  assert.equal(selectRange(body, 'bytes=2-9999999999999999999').contentRange, 'bytes 2-3/4');
  assert.equal(selectRange(body, 'bytes=-2').contentRange, 'bytes 2-3/4');
  assert.equal(selectRange(body, 'bytes=2-').contentRange, 'bytes 2-3/4');
});

test('separate unsatisfiable ranges from ignored unsupported ones', () => {
  const body = Buffer.from('abc');
  assert.deepEqual(selectRange(body, 'bytes=3-'), { status: 416, contentRange: 'bytes */3' });
  assert.equal(selectRange(Buffer.alloc(0), 'bytes=-1').status, 416);
  assert.equal(selectRange(body, 'bytes=-0').status, 416);
  for (const range of ['bytes=0-1,2-2', 'bytes=2-1', 'items=0-1', 'bytes=-', 'bytes=0-1\n']) {
    assert.deepEqual(selectRange(body, range), { status: 200, body });
  }
});
