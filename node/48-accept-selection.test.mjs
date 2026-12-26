// Run: node --test node/48-accept-selection.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Selection for two parameter-free representations. Caller supplies parsed,
// validated Accept ranges (unique ranges, q in [0,1]); this is not a header parser.
function select(ranges = [{ type: '*/*', q: 1 }]) {
  const supported = ['application/json', 'text/plain'];
  const scored = supported.map(type => {
    const [major] = type.split('/');
    const match = [type, major + '/*', '*/*']
      .map(wanted => ranges.find(range => range.type === wanted))
      .find(Boolean);
    return { type, q: match?.q ?? 0 };
  });
  // Stable server order breaks equal client preferences.
  const best = scored.sort((a, b) => b.q - a.q)[0];
  return best.q > 0
    ? { status: 200, type: best.type, vary: 'Accept' }
    : { status: 406, vary: 'Accept' };
}

test('specific exclusion overrides a wildcard and positive choices are ranked by q', () => {
  assert.deepEqual(select([{ type: '*/*', q: 1 }, { type: 'application/json', q: 0 }]),
    { status: 200, type: 'text/plain', vary: 'Accept' });
  assert.equal(select([{ type: 'text/*', q: 0.8 }, { type: 'application/json', q: 0.5 }]).type,
    'text/plain');
  assert.equal(select([{ type: 'application/*', q: 1 }, { type: 'text/plain', q: 0.8 },
    { type: 'application/json', q: 0.2 }]).type, 'text/plain');
});

test('unsupported or excluded representations get 406; omitted header uses preference', () => {
  assert.deepEqual(select([{ type: 'image/png', q: 1 }]), { status: 406, vary: 'Accept' });
  assert.deepEqual(select([{ type: '*/*', q: 0 }]), { status: 406, vary: 'Accept' });
  assert.equal(select().type, 'application/json');
});
