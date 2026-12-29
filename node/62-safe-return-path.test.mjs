// Run: node --test node/62-safe-return-path.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// After login, redirect only to an allowed local destination. The URL
// parser normalizes dot segments; reject protocol-relative URLs,
// backslashes, control characters and encoded path separators.
const allowed = new Set(['/dashboard', '/orders', '/settings']);
function returnPath(input) {
  if (typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//') ||
      /[\\\u0000-\u001f\u007f]/.test(input) || /%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i.test(input))
    return '/dashboard';
  const origin = 'https://app.example.test';
  const url = new URL(input, origin);
  if (url.origin !== origin || !allowed.has(url.pathname)) return '/dashboard';
  return url.pathname + url.search + url.hash;
}
test('valid allowlisted relative destinations retain query and hash', () => {
  assert.equal(returnPath('/orders?page=2#recent'), '/orders?page=2#recent');
  assert.equal(returnPath('/settings'), '/settings');
});
test('external, ambiguous and unknown destinations are rejected', () => {
  for (const invalid of ['https://evil.test/', '//evil.test/', '/\\evil.test/',
    '/%2f%2fevil.test', '/orders%0d%0a', '/settings/../admin', '/admin', null]) {
    assert.equal(returnPath(invalid), '/dashboard');
  }
});
