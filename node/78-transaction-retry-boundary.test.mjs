// Run: node --test node/78-transaction-retry-boundary.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Synthetic PostgreSQL transaction retry boundary. Each attempt acquires a
// fresh client; retry only an explicit serialization/deadlock error after
// successful rollback. No external effects may run inside the callback.
async function transaction(pool,work,maxAttempts=3){
  if(!Number.isInteger(maxAttempts)||maxAttempts<1)throw TypeError('invalid attempts');
  for(let attempt=1;attempt<=maxAttempts;attempt++){
    const client=await pool.connect();
    let began=false,committing=false,discard=false,retry=false;
    try{
      await client.query('BEGIN');began=true;
      const result=await work(client);
      committing=true;await client.query('COMMIT');return result;
    }catch(error){
      if(began){
        try{await client.query('ROLLBACK')}catch{discard=true}
      }else discard=true;
      const knownAbort=['40001','40P01'].includes(error?.code);
      if((committing&&!knownAbort)||String(error?.code??'').startsWith('08'))discard=true;
      retry=began&&!discard&&knownAbort&&attempt<maxAttempts;
      if(!retry)throw error;
    }finally{
      client.release(discard);
    }
  }
}
function fakePool({rollbackFails=false,commitCode=null}={}){
  const log=[];
  let n=0;
  return {log,async connect(){
    const id=++n;
    return {id,async query(sql){
      log.push([id,sql]);
      if(rollbackFails&&sql==='ROLLBACK')throw Error('failed rollback');
      if(commitCode&&sql==='COMMIT')throw coded(commitCode);
    },release(discard){log.push([id,'release',discard])}}
  }};
}
const coded=code=>Object.assign(Error(code),{code});
test('serialization retry replays the entire unit on a fresh client',async()=>{
  const pool=fakePool(),calls=[];
  const result=await transaction(pool,async c=>{
    calls.push(c.id);
    if(c.id===1)throw coded('40001');
    return 42;
  });
  assert.equal(result,42);assert.deepEqual(calls,[1,2]);
  assert.deepEqual(pool.log,[[1,'BEGIN'],[1,'ROLLBACK'],[1,'release',false],[2,'BEGIN'],[2,'COMMIT'],[2,'release',false]]);
});
test('unknown outcome, nonretryable errors and exhausted attempts stop without repeating',async()=>{
  for(const code of ['08006','23505']){
    const pool=fakePool();
    await assert.rejects(transaction(pool,async()=>{throw coded(code)}),{code});
    assert.equal(pool.log.filter(x=>x[1]==='BEGIN').length,1);
  }
  const pool=fakePool();
  await assert.rejects(transaction(pool,async()=>{throw coded('40P01')},2),{code:'40P01'});
  assert.equal(pool.log.filter(x=>x[1]==='BEGIN').length,2);
});
test('a rollback failure discards the connection and prevents a retry',async()=>{
  const pool=fakePool({rollbackFails:true});
  await assert.rejects(transaction(pool,async()=>{throw coded('40001')}),{code:'40001'});
  assert.deepEqual(pool.log,[[1,'BEGIN'],[1,'ROLLBACK'],[1,'release',true]]);
});

test('lost connection during COMMIT has unknown outcome, so discard and do not replay',async()=>{
  const pool=fakePool({commitCode:'08006'});
  let calls=0;
  await assert.rejects(transaction(pool,async()=>++calls),{code:'08006'});
  assert.equal(calls,1);
  assert.deepEqual(pool.log,[[1,'BEGIN'],[1,'COMMIT'],[1,'ROLLBACK'],[1,'release',true]]);
});
