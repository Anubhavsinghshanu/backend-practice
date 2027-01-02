// Run: node --test node/77-queue-producer-rollout-gate.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Choose a wire format supported by every expected consumer in a synthetic
// fleet snapshot. Heartbeats are evidence, not a guarantee about a live fleet.
// Real deployments also need admission control and rollout fencing.
function chooseFormat(expected,heartbeats,now,maxAge){
  if(!Number.isSafeInteger(now)||!Number.isSafeInteger(maxAge)||maxAge<0||
     !Array.isArray(expected)||!expected.length||new Set(expected).size!==expected.length)
    throw TypeError('invalid fleet inventory');
  const supported=[];
  for(const id of expected){
    const matches=heartbeats.filter(x=>x.id===id);
    if(matches.length!==1)return null;
    const h=matches[0];
    if(!Number.isSafeInteger(h.at)||h.at>now||now-h.at>maxAge||
       !Array.isArray(h.versions)||!h.versions.every(v=>Number.isInteger(v)&&v>0))return null;
    supported.push(h.versions);
  }
  return [2,1].find(v=>supported.every(list=>list.includes(v)))??null;
}
const old={id:'a',at:100,versions:[1]},newer={id:'b',at:100,versions:[1,2]};
test('mixed fleet retains old format; fully upgraded fleet permits new format',()=>{
  assert.equal(chooseFormat(['a','b'],[old,newer],110,10),1);
  assert.equal(chooseFormat(['a','b'],[{...old,versions:[1,2]},newer],110,10),2);
});
test('missing, stale, duplicate or incompatible consumers block emission',()=>{
  for(const fleet of [[old],[old,{...newer,at:99}],[old,newer,newer],[old,{...newer,at:111}],[old,{...newer,versions:[2]}]])
    assert.equal(chooseFormat(['a','b'],fleet,110,10),null);
});
