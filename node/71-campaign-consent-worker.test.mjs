// Run: node --test node/71-campaign-consent-worker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Sequential delivery model with a fake sender that supports an idempotency
// key. A real external send cannot be atomic with local consent updates.
async function dispatch(job,{permission,history,sender}){
  const previous=history.get(job.id);
  if(previous==='suppressed'||previous==='sent')return previous;
  // Never use the eligibility stored in the queued payload.
  if(await permission(job.recipient,job.channel,job.purpose)!==true){
    history.set(job.id,'suppressed');return 'suppressed';
  }
  await sender(job.id,job.recipient);
  history.set(job.id,'sent');return 'sent';
}
const job={id:'campaign-1-person-9',recipient:'person-9',channel:'email',purpose:'marketing',eligibleAtQueueTime:true};
test('withdrawal while queued suppresses both first attempt and redelivery',async()=>{
  let allowed=true,calls=0;
  const deps={permission:async()=>allowed,history:new Map(),sender:async()=>{calls++}};
  allowed=false;
  assert.equal(await dispatch(job,deps),'suppressed');
  allowed=true; // A later opt-in does not resurrect this old campaign job.
  assert.equal(await dispatch(job,deps),'suppressed');
  assert.equal(calls,0);
});
test('fake idempotent sender recovers from lost acknowledgment without another effect',async()=>{
  const delivered=new Set(),attempts=[];
  let loseReply=true;
  const deps={permission:async()=>true,history:new Map(),sender:async key=>{
    attempts.push(key);delivered.add(key);
    if(loseReply){loseReply=false;throw Error('lost reply')}
  }};
  await assert.rejects(dispatch(job,deps),/lost reply/);
  assert.equal(await dispatch(job,deps),'sent');
  assert.equal(await dispatch(job,deps),'sent');
  assert.deepEqual(attempts,[job.id,job.id]);assert.equal(delivered.size,1);
});
test('failed consent lookup is retriable, not permission to send',async()=>{
  let calls=0;
  const deps={permission:async()=>{throw Error('unavailable')},history:new Map(),sender:async()=>{calls++}};
  await assert.rejects(dispatch(job,deps),/unavailable/);assert.equal(calls,0);assert.equal(deps.history.size,0);
});
