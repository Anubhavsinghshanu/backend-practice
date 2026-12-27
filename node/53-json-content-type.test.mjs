// Run: node --test node/53-json-content-type.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Intentionally narrow API contract: application/json, optionally one UTF-8
// charset parameter. Unknown parameters/media types aren't accepted.
function parseJsonRequest(contentType, body) {
  if (typeof contentType !== 'string' ||
      !/^application\/json(?:[ \t]*;[ \t]*charset[ \t]*=[ \t]*(?:utf-8|"utf-8"))?[ \t]*$/i.test(contentType) ||
      /[\r\n]/.test(contentType))
    return { status: 415 };
  try { return { status: 200, value: JSON.parse(body) }; }
  catch { return { status: 400 }; }
}

test('case-insensitive type and accepted charset do not alter JSON data', () => {
  for (const type of ['application/json','Application/JSON; Charset="UTF-8"','application/json ; charset = utf-8']) {
    assert.deepEqual(parseJsonRequest(type, '{"name":"café"}'), { status: 200, value: { name: 'café' } });
  }
});
test('wrong media type takes priority over syntax; wrong JSON is 400', () => {
  for (const type of [undefined, 'text/plain','application/jsonp','application/json; charset=latin1',
    'application/json; charset=utf-8; charset=utf-8','application/json\n'])
    assert.deepEqual(parseJsonRequest(type, '{'), { status: 415 });
  assert.deepEqual(parseJsonRequest('application/json', '{'), { status: 400 });
});
