// Run: node --test node/73-stable-experiment-buckets.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

// Deterministic experiment assignment from tenant, experiment and recipient.
// Not a security boundary; persist the experiment configuration separately.
function bucket(tenant,experiment,recipient){
  const parts=[tenant,experiment,recipient];
  if(parts.some(x=>typeof x!=='string'||!x||x.length>128))throw TypeError('invalid assignment scope');
  const digest=createHash('sha256').update(JSON.stringify(parts)).digest();
  // Scale a uniform 32-bit integer to 0..9999 without modulo bias greater
  // than one source integer per bucket.
  return Math.floor(digest.readUInt32BE(0)*10000/2**32);
}
function variant(tenant,experiment,recipient,rolloutBP){
  if(!Number.isInteger(rolloutBP)||rolloutBP<0||rolloutBP>10000)throw RangeError('invalid rollout');
  return bucket(tenant,experiment,recipient)<rolloutBP?'treatment':'control';
}
test('bucket remains stable, range is bounded and rollout expansion is monotone',()=>{
  for(let i=0;i<1000;i++){
    const id='recipient-'+i,b=bucket('tenant-a','experiment-v1',id);
    assert.ok(Number.isInteger(b)&&b>=0&&b<10000);
    assert.equal(b,bucket('tenant-a','experiment-v1',id));
    assert.equal(variant('tenant-a','experiment-v1',id,0),'control');
    assert.equal(variant('tenant-a','experiment-v1',id,10000),'treatment');
    if(variant('tenant-a','experiment-v1',id,1000)==='treatment')
      assert.equal(variant('tenant-a','experiment-v1',id,3000),'treatment');
  }
});
test('scope affects assignment; input tuple boundaries are not ambiguous',()=>{
  const ids=Array.from({length:50},(_,i)=>String(i));
  assert.ok(ids.some(id=>bucket('a','x',id)!==bucket('b','x',id)));
  assert.ok(ids.some(id=>bucket('a','x',id)!==bucket('a','y',id)));
  assert.throws(()=>variant('a','x','1',10001),/rollout/);
  assert.throws(()=>bucket('','x','1'),/scope/);
});
