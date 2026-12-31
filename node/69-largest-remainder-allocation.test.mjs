// Run: node --test node/69-largest-remainder-allocation.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Allocate indivisible minor units by nonnegative integer weights. Allocate
// largest remainders first, break ties by stable ID, never use floating point.
function allocate(total,weights) {
  if (typeof total!=='bigint' || total<0n || !Array.isArray(weights) || !weights.length ||
      weights.some(x=>typeof x.id!=='string'|| !x.id || typeof x.weight!=='bigint'||x.weight<0n) ||
      new Set(weights.map(x=>x.id)).size!==weights.length) throw new TypeError('invalid allocation');
  const denominator=weights.reduce((s,x)=>s+x.weight,0n);
  if (!denominator) throw new TypeError('zero total weight');
  const rows=weights.map(({id,weight})=>({id,amount:total*weight/denominator,remainder:total*weight%denominator}));
  let left=total-rows.reduce((s,x)=>s+x.amount,0n);
  rows.sort((a,b)=>a.remainder===b.remainder?(a.id<b.id?-1:a.id>b.id?1:0):(a.remainder>b.remainder?-1:1));
  for (const row of rows) if(left>0n){row.amount++;left--;}
  return Object.fromEntries(rows.map(({id,amount})=>[id,amount]));
}
test('equal weights use stable tie-breaking; shuffled input gives the same result',()=>{
  const weights=[{id:'c',weight:1n},{id:'b',weight:1n},{id:'a',weight:1n}];
  assert.deepEqual(allocate(5n,weights),{a:2n,b:2n,c:1n});
  assert.deepEqual(allocate(5n,[...weights].reverse()),allocate(5n,weights));
});
test('zero weight, tiny totals and large values preserve exact conservation',()=>{
  const weights=[{id:'a',weight:3n},{id:'b',weight:1n},{id:'c',weight:0n}];
  for (const total of [0n,1n,100n,90071992547409937n]){
    const amounts=allocate(total,weights);
    assert.equal(Object.values(amounts).reduce((a,b)=>a+b,0n),total);
    assert.equal(amounts.c,0n);
    for(const amount of Object.values(amounts)) assert.ok(amount>=0n);
  }
  assert.deepEqual(allocate(100n,weights),{a:75n,b:25n,c:0n});
  assert.throws(()=>allocate(1n,[{id:'x',weight:0n}]),/zero/);
  assert.throws(()=>allocate(1n,[{id:'x',weight:1n},{id:'x',weight:1n}]),/invalid/);
});
