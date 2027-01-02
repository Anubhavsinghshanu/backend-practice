// Run: node --test node/76-migration-read-compatibility.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Explicit migration marker keeps a real null distinct from "not backfilled".
// Once read cutover is required, missing new state is an invariant failure.
function readLabel(row,{requireNew=false}={}){
  if(row.migrated===true){
    if(!Object.hasOwn(row,'labelV2')||
       (row.labelV2!==null&&typeof row.labelV2!=='string'))throw Error('invalid migrated value');
    return {value:row.labelV2,source:'new'};
  }
  if(row.migrated!==false||requireNew)throw Error('migration incomplete');
  if(!Object.hasOwn(row,'legacyLabel')||
     (row.legacyLabel!==null&&typeof row.legacyLabel!=='string'))throw Error('invalid legacy value');
  return {value:row.legacyLabel,source:'legacy'};
}
test('new null and empty values do not fall through to previous data',()=>{
  for(const value of [null,'','new']){
    assert.deepEqual(readLabel({migrated:true,labelV2:value,legacyLabel:'old'}),{value,source:'new'});
  }
  assert.deepEqual(readLabel({migrated:false,legacyLabel:'old'}),{value:'old',source:'legacy'});
});
test('strict cutover and malformed migrated rows cannot silently fall back',()=>{
  assert.throws(()=>readLabel({migrated:false,legacyLabel:'old'},{requireNew:true}),/incomplete/);
  assert.throws(()=>readLabel({migrated:true,legacyLabel:'old'}),/invalid migrated/);
  assert.throws(()=>readLabel({legacyLabel:'old'}),/incomplete/);
});
