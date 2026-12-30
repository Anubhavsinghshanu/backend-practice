// Run: node --test node/65-asset-label-lookup.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Canonicalize only a documented asset label grammar. Never turn arbitrary
// user text or Unicode lookalikes into an asset identifier.
function canonicalLabel(raw) {
  if (typeof raw !== 'string' || raw.length > 32) return null;
  const match = /^([a-zA-Z]{2,5})[- ]?([0-9]{4,6})$/.exec(raw.trim());
  return match ? `${match[1].toUpperCase()}-${match[2]}` : null;
}
function lookupAsset(raw, assets) {
  const label = canonicalLabel(raw);
  if (label === null) return { status: 'invalid' };
  const matched = assets.filter(asset => canonicalLabel(asset.label) === label);
  if (matched.length === 0) return { status: 'missing' };
  if (matched.length > 1) return { status: 'ambiguous' };
  return { status: 'found', id: matched[0].id };
}
const assets = [{ id: 1, label:'LT-0001' }, {id:2,label:'MN-0001'},{id:3,label:'LT-0010'}];
test('trim and case normalization support scanner variants without dropping leading zeroes', () => {
  assert.deepEqual(lookupAsset(' lt 0001 ',assets), {status:'found',id:1});
  assert.deepEqual(lookupAsset('lt0010',assets), {status:'found',id:3});
  assert.deepEqual(lookupAsset('LT-9999',assets), {status:'missing'});
});
test('invalid syntax and conflicting canonical rows are not silently selected', () => {
  for (const raw of ['LT-1','ＬＴ-0001','LT--0001','LT0001/','LT  0001',null])
    assert.deepEqual(lookupAsset(raw,assets), {status:'invalid'});
  assert.deepEqual(lookupAsset('LT0001',[...assets,{id:9,label:'lt 0001'}]), {status:'ambiguous'});
});
