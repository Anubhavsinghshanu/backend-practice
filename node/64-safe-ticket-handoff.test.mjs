// Run: node --test node/64-safe-ticket-handoff.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Build a bounded handoff from audited fields only. Raw notes, tokens, names
// and untrusted evidence values are never interpolated into this export.
const signals = new Map([['link-down', 'Network link is down'], ['disk-full', 'Disk is full']]);
function handoff(ticket) {
  if (typeof ticket.id !== 'string' || !/^T-[0-9]{1,8}$/.test(ticket.id) || /[\r\n]/.test(ticket.id) || !['desktop','network','unassigned'].includes(ticket.team))
    throw new TypeError('invalid ticket identity');
  if (!Array.isArray(ticket.evidence) || ticket.evidence.length > 100)
    throw new TypeError('invalid evidence list');
  const known = [...new Set(ticket.evidence.filter(id => signals.has(id)))].sort();
  const output = [`Ticket ${ticket.id}`, `Team: ${ticket.team}`,
    ...known.map(id => `Signal: ${signals.get(id)}`), 'Human review required'].join('\n');
  if (Buffer.byteLength(output) > 256) throw new RangeError('handoff too large');
  return output;
}
test('handoff contains only approved signal labels and structured identifiers', () => {
  const output = handoff({ id: 'T-17', team: 'network',
    evidence: ['link-down','link-down','token=secret','disk-full'],
    notes: 'password=secret', ownerEmail: 'example@example.test' });
  assert.equal(output, 'Ticket T-17\nTeam: network\nSignal: Disk is full\nSignal: Network link is down\nHuman review required');
  assert.ok(Buffer.byteLength(output) <= 256);
});
test('missing evidence is explicit; markup and overlong input cannot appear in output', () => {
  assert.equal(handoff({ id:'T-1',team:'unassigned',evidence:[] }),
    'Ticket T-1\nTeam: unassigned\nHuman review required');
  assert.throws(() => handoff({id:'T-1\npassword',team:'network',evidence:[]}), /identity/);
  assert.throws(() => handoff({id:'T-1\n',team:'network',evidence:[]}), /identity/);
  assert.throws(() => handoff({id:'T-1',team:'network',evidence:Array(101).fill('link-down')}), /evidence/);
});
