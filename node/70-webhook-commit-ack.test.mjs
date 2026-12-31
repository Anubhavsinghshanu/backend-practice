// Run: node --test node/70-webhook-commit-ack.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Synthetic HTTP handler contract. Durable store is injected; this test
// exercises acknowledgment timing, not actual HTTP or a payment provider.
async function receive(event,{verify,store}){
  if(!verify(event)) return {status:400};
  try {
    const result=await store.recordAtomic(event);
    return result==='collision'?{status:409}:{status:200};
  } catch {
    return {status:503};
  }
}
function memoryStore(){
  const events=new Map();
  let failNext=false;
  return {
    events,
    failOnce(){failNext=true;},
    async recordAtomic(event){
      if(failNext){failNext=false;throw new Error('rollback');}
      const old=events.get(event.id);
      if(old!==undefined)return old===event.kind?'duplicate':'collision';
      events.set(event.id,event.kind);return 'inserted';
    }
  };
}
test('acknowledge only after durable record resolves',async()=>{
  let commit;
  const gate=new Promise(resolve=>{commit=resolve});
  let settled=false;
  const response=receive({id:'a',kind:'captured'},{verify:()=>true,store:{recordAtomic:()=>gate}})
    .then(x=>{settled=true;return x});
  await Promise.resolve();assert.equal(settled,false);
  commit('inserted');assert.deepEqual(await response,{status:200});
});
test('failed persistence asks for retry; redelivery succeeds without a second effect',async()=>{
  const store=memoryStore(),deps={verify:()=>true,store},event={id:'a',kind:'captured'};
  store.failOnce();assert.deepEqual(await receive(event,deps),{status:503});assert.equal(store.events.size,0);
  assert.deepEqual(await receive(event,deps),{status:200});
  assert.deepEqual(await receive(event,deps),{status:200});assert.equal(store.events.size,1);
  assert.deepEqual(await receive({...event,kind:'authorized'},deps),{status:409});
  assert.equal(store.events.get('a'),'captured');
  assert.deepEqual(await receive({id:'b',kind:'captured'},{verify:()=>false,store}),{status:400});
  assert.equal(store.events.size,1);
});
