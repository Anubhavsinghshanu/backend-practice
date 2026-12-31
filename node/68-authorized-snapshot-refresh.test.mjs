// Run: node --test node/68-authorized-snapshot-refresh.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Notifications are invalidation hints; fetch authenticated snapshots on
// reconnect. Never render an older request or one from a previous session.
function createRefresh(fetchSnapshot) {
  let session=0, generation=0, snapshot=null;
  return {
    invalidateSession() { session++; generation++; snapshot=null; },
    get current() { return snapshot; },
    async refresh(dealId) {
      if (snapshot && snapshot.id!==dealId) snapshot=null;
      const epoch=session, request=++generation;
      try {
        const result=await fetchSnapshot(dealId);
        if (epoch!==session || request!==generation) return 'stale';
        if (result.status===403 || result.status===404) { snapshot=null; return 'unavailable'; }
        if (result.status!==200) return 'retry';
        if (result.body?.id!==dealId || !Number.isSafeInteger(result.body.revision)) return 'retry';
        if (snapshot?.id===dealId && result.body.revision<snapshot.revision) return 'stale';
        snapshot={...result.body};
        return 'updated';
      } catch {
        return epoch===session && request===generation ? 'retry' : 'stale';
      }
    }
  };
}
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {resolve,promise}};
const response=(revision,state)=>({status:200,body:{id:1,revision,state}});
test('out-of-order refresh results cannot replace a later authorized snapshot', async () => {
  const a=deferred(),b=deferred(),q=[a,b];
  const view=createRefresh(()=>q.shift().promise);
  const first=view.refresh(1),second=view.refresh(1);
  b.resolve(response(2,'captured')); assert.equal(await second,'updated');
  a.resolve(response(1,'authorized')); assert.equal(await first,'stale');
  assert.equal(view.current.state,'captured');
});
test('session invalidation discards in-flight reads and access revocation clears data', async () => {
  const a=deferred();const q=[a.promise,Promise.resolve(response(3,'captured')),Promise.resolve({status:403})];
  const view=createRefresh(()=>q.shift());
  const first=view.refresh(1);view.invalidateSession();
  a.resolve(response(2,'captured')); assert.equal(await first,'stale');assert.equal(view.current,null);
  assert.equal(await view.refresh(1),'updated');
  assert.equal(await view.refresh(1),'unavailable');assert.equal(view.current,null);
});
test('a lagging replica or network failure cannot roll back the current view', async () => {
  const q=[()=>response(4,'captured'),()=>response(3,'authorized'),()=>{throw new Error('offline')}];
  const view=createRefresh(()=>q.shift()());
  assert.equal(await view.refresh(1),'updated');assert.equal(await view.refresh(1),'stale');
  assert.equal(await view.refresh(1),'retry');assert.equal(view.current.revision,4);
});

test('changing transaction clears the previous view even if the new request fails',async()=>{
  const view=createRefresh(id=>id===1?response(3,'captured'):{status:503});
  assert.equal(await view.refresh(1),'updated');
  assert.equal(await view.refresh(2),'retry');assert.equal(view.current,null);
});
