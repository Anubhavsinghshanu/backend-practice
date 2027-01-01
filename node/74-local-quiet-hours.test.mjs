// Run: node --test node/74-local-quiet-hours.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Evaluate a supplied instant in the recipient's IANA time zone.
// Quiet window [start,end) can span midnight. Missing/invalid zone fails closed.
function isQuiet(instant,zone,start,end){
  if(!(instant instanceof Date)||!Number.isFinite(instant.valueOf())||
     typeof zone!=='string'||!zone||
     ![start,end].every(x=>Number.isInteger(x)&&x>=0&&x<1440)||start===end)
    throw TypeError('invalid quiet-hour policy');
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(instant);
  const local=Number(parts.find(x=>x.type==='hour').value)*60+Number(parts.find(x=>x.type==='minute').value);
  return start<end ? local>=start&&local<end : local>=start||local<end;
}
test('midnight-spanning window handles exact start and end in local time',()=>{
  const quiet=s=>isQuiet(new Date(s),'Asia/Kolkata',22*60,8*60);
  assert.equal(quiet('2027-01-01T16:29:00Z'),false);
  assert.equal(quiet('2027-01-01T16:30:00Z'),true);
  assert.equal(quiet('2027-01-02T02:29:00Z'),true);
  assert.equal(quiet('2027-01-02T02:30:00Z'),false);
});
test('repeated local DST hour is quiet for both actual instants; invalid zone does not permit dispatch',()=>{
  for(const at of ['2026-11-01T05:30:00Z','2026-11-01T06:30:00Z'])
    assert.equal(isQuiet(new Date(at),'America/New_York',60,120),true);
  assert.throws(()=>isQuiet(new Date(),'Not/AZone',60,120),RangeError);
  assert.throws(()=>isQuiet(new Date(),'UTC',60,60),/invalid/);
});
