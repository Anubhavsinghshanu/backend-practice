// Run: node --test node/66-incident-suggestion-window.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Suggest correlation only among distinct unresolved devices reporting the
// same allowlisted signal in a common site during a fixed lookback window.
const knownSignals = new Set(['gateway-timeout','dns-failure']);
function suggestIncidents(tickets, now, windowMs) {
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(windowMs) || windowMs <= 0)
    throw new TypeError('invalid window');
  const groups = new Map();
  for (const t of tickets) {
    if (t.resolved || !knownSignals.has(t.signal) || !Number.isSafeInteger(t.at) ||
        t.at < now-windowMs || t.at > now ||
        typeof t.site !== 'string' || !t.site || typeof t.device !== 'string' || !t.device) continue;
    const key = JSON.stringify([t.site,t.signal]);
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key).add(t.device);
  }
  return [...groups.entries()].filter(([,devices]) => devices.size >= 2)
    .sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key,devices]) => ({ site: JSON.parse(key)[0], signal: JSON.parse(key)[1],
      devices: [...devices].sort(), decision: 'review-required' }));
}
const base = { site:'office-a', signal:'gateway-timeout', resolved:false };
test('window boundaries count once and duplicate reports from one device do not inflate evidence', () => {
  const tickets = [
    {...base, device:'b',at:1000}, {...base,device:'a',at:1100},
    {...base,device:'b',at:1050}, {...base,device:'c',at:999},
    {...base,device:'d',at:1101}, {...base,device:'e',at:1040,resolved:true},
    {...base,device:'f',at:1040,signal:'healthy'}, {...base,device:'g',at:1040,site:'office-b'}
  ];
  const expected = [{site:'office-a',signal:'gateway-timeout',devices:['a','b'],decision:'review-required'}];
  assert.deepEqual(suggestIncidents(tickets,1100,100),expected);
  assert.deepEqual(suggestIncidents([...tickets].reverse(),1100,100),expected);
});
test('one device or incompatible signals cannot suggest a shared incident', () => {
  assert.deepEqual(suggestIncidents([{...base,device:'a',at:1000},{...base,device:'a',at:1001},
    {...base,device:'b',at:1001,signal:'dns-failure'}],1100,100),[]);
  assert.throws(() => suggestIncidents([],1100,0), /window/);
});
