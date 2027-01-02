// Run: node --test node/75-migration-checksum-plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

// Validate the deployed migration history as a prefix of immutable files.
// This plans pending migrations; it does not execute SQL or acquire a lock.
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function pending(files,applied){
  const ordered=[...files].sort((a,b)=>a.version-b.version);
  if(ordered.some((f,i)=>f.version!==i+1||typeof f.sql!=='string'))
    throw Error('invalid migration sequence');
  if(applied.length>ordered.length)throw Error('unknown applied migration');
  for(let i=0;i<applied.length;i++){
    if(applied[i].version!==ordered[i].version||applied[i].checksum!==sha(ordered[i].sql))
      throw Error('migration history mismatch');
  }
  return ordered.slice(applied.length).map(f=>({version:f.version,checksum:sha(f.sql)}));
}
const files=[{version:1,sql:'CREATE TABLE example(id int);'},{version:2,sql:'ALTER TABLE example ADD COLUMN name text;'}];
test('pending plan is ordered and repeated runs with matching history do nothing',()=>{
  const first={version:1,checksum:sha(files[0].sql)};
  const second={version:2,checksum:sha(files[1].sql)};
  assert.deepEqual(pending([...files].reverse(),[first]),[second]);
  assert.deepEqual(pending(files,[first,second]),[]);
});
test('edited, removed, duplicate or skipped migrations stop planning',()=>{
  const old={version:1,checksum:sha(files[0].sql)};
  assert.throws(()=>pending([{version:1,sql:files[0].sql+'\n'},files[1]],[old]),/mismatch/);
  assert.throws(()=>pending([], [old]),/unknown/);
  assert.throws(()=>pending([files[0],files[0]],[]),/sequence/);
  assert.throws(()=>pending([files[1]],[]),/sequence/);
  assert.throws(()=>pending(files,[{version:2,checksum:sha(files[1].sql)}]),/mismatch/);
});
