// Run: node --test node/63-runbook-draft-validation.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// A model proposes an ID, never executable instructions. Only a predefined
// runbook step with observed evidence can be suggested for human review.
function validateDraft(raw, runbook, observed) {
  const manual = reason => ({ status: 'manual', reason });
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 2048) return manual('invalid-output');
  let draft;
  try { draft = JSON.parse(raw); } catch { return manual('invalid-output'); }
  if (!draft || Array.isArray(draft) || typeof draft !== 'object' ||
      Object.keys(draft).sort().join(',') !== 'evidence,step' ||
      typeof draft.step !== 'string' || !Array.isArray(draft.evidence) ||
      draft.evidence.length === 0 || draft.evidence.length > 8 ||
      draft.evidence.some(id => typeof id !== 'string') ||
      new Set(draft.evidence).size !== draft.evidence.length)
    return manual('invalid-output');
  const step = runbook.get(draft.step);
  if (!step) return manual('unknown-step');
  if (draft.evidence.some(id => !observed.has(id) || !step.allowed.has(id)) ||
      !step.required.every(id => draft.evidence.includes(id))) return manual('insufficient-evidence');
  return { status: 'suggested', step: draft.step, evidence: [...draft.evidence] };
}
const runbook = new Map([['check-network', {
  allowed: new Set(['link-down', 'gateway-timeout']), required: ['link-down']
}]]);
test('a declared step with relevant evidence becomes a suggestion, not an action', () => {
  assert.deepEqual(validateDraft('{"step":"check-network","evidence":["link-down"]}', runbook,
    new Set(['link-down'])), { status: 'suggested', step: 'check-network', evidence: ['link-down'] });
});
test('malformed, unknown, invented, duplicate or insufficient evidence is escalated', () => {
  const observed = new Set(['link-down', 'gateway-timeout', 'disk-full']);
  for (const raw of ['not JSON', '{}', '{"step":"arbitrary-command","evidence":["link-down"]}',
    '{"step":"check-network","evidence":[]}', '{"step":"check-network","evidence":["unknown"]}',
    '{"step":"check-network","evidence":["gateway-timeout"]}',
    '{"step":"check-network","evidence":["link-down","disk-full"]}',
    '{"step":"check-network","evidence":["link-down","link-down"]}',
    '{"step":"check-network","evidence":["link-down"],"execute":true}', ' '.repeat(2049)])
    assert.equal(validateDraft(raw, runbook, observed).status, 'manual');
  assert.equal(validateDraft('{"step":"check-network","evidence":["link-down"]}', runbook,
    new Set()).reason, 'insufficient-evidence');
});
