// Run: node --test node/67-payment-event-envelope.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Synthetic schema, NOT any provider's webhook contract. Assume the raw
// request signature was verified before parsing. Preserve exact integer amounts.
function parseEvent(raw) {
  if (!Buffer.isBuffer(raw) || raw.length > 4096) throw new TypeError('invalid body');
  const event = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(raw));
  const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) && !/[\r\n]/.test(value);
  if (!event || typeof event !== 'object' || Array.isArray(event) ||
      !id(event.eventId) || !id(event.paymentId) || !['authorized','captured'].includes(event.kind) ||
      !Number.isSafeInteger(event.amountMinor) || event.amountMinor <= 0 ||
      !['INR','USD'].includes(event.currency)) throw new TypeError('invalid event');
  const {eventId,paymentId,kind,amountMinor,currency}=event;
  return {eventId,paymentId,kind,amountMinor,currency};
}
const event = {eventId:'evt-1',paymentId:'p-1',kind:'captured',amountMinor:12345,currency:'INR'};
const encode = value => Buffer.from(JSON.stringify(value));
test('only canonical fields and safe minor-unit amounts enter the domain', () => {
  assert.deepEqual(parseEvent(encode({...event, metadata:{private:'ignore'}, status:'other'})),event);
});
test('malformed UTF-8, unknown event types, wrong currency or unsafe amounts are rejected', () => {
  for (const patch of [{kind:'paid'}, {currency:'inr'}, {eventId:'x\n'}, {paymentId:1},
    {amountMinor:'100'}, {amountMinor:1.5}, {amountMinor:-1}, {amountMinor:Number.MAX_SAFE_INTEGER+1}])
    assert.throws(() => parseEvent(encode({...event,...patch})), /invalid event/);
  assert.throws(() => parseEvent(Buffer.alloc(4097)), /invalid body/);
  assert.throws(() => parseEvent(Buffer.from([0xc3,0x28])), TypeError);
});
