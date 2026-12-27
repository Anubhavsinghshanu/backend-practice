// Run: node --test node/52-decimal-minor-units.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Contract: nonnegative, canonical decimal strings with at most two places.
// Keep money in integer minor units, never multiply a binary floating value.
function minorUnits(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]{0,14})(?:\.[0-9]{1,2})?(?![\s\S])/.test(value))
    throw new TypeError('invalid amount');
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

test('exact decimal conversion and arithmetic beyond safe Number precision', () => {
  assert.equal(minorUnits('0.29'), 29n);
  assert.equal(minorUnits('10.1'), 1010n);
  assert.equal(minorUnits('999999999999999.99'), 99999999999999999n);
  assert.equal(minorUnits('1.05') + minorUnits('0.19'), 124n);
});
test('reject rounding, coercion, exponent, sign and ambiguous formatting', () => {
  for (const amount of ['1.005', 1.2, '1e3', '-1', '01.00', ' 1.00', '1.', '0.001', '1\n', '1000000000000000'])
    assert.throws(() => minorUnits(amount), /invalid amount/);
});
