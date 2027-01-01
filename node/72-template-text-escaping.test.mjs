// Run: node --test node/72-template-text-escaping.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// A tiny fixed-layout HTML TEXT-NODE renderer. Do not use its escape
// function for URLs, attribute names, JavaScript, CSS, or untrusted templates.
const escapeText=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderNotice(fields){
  const {title,description}=fields;
  for(const value of [title,description]){
    if(typeof value!=='string'||Buffer.byteLength(value)>300)throw TypeError('invalid text field');
  }
  return '<h1>'+escapeText(title)+'</h1><p>'+escapeText(description)+'</p>';
}
test('untrusted field data appears as text, not executable or structural markup',()=>{
  assert.equal(renderNotice({title:'A & B',description:'<img src=x onerror=alert(1)> "test"'}),
    '<h1>A &amp; B</h1><p>&lt;img src=x onerror=alert(1)&gt; &quot;test&quot;</p>');
});
test('no arbitrary template keys are rendered; byte limit includes UTF-8',()=>{
  assert.equal(renderNotice({title:'Hi',description:'',html:'<script>bad()</script>'}),'<h1>Hi</h1><p></p>');
  assert.throws(()=>renderNotice({title:'é'.repeat(151),description:''}),/invalid/);
  assert.throws(()=>renderNotice({title:'Hi',description:null}),/invalid/);
});
