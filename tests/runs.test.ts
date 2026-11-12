import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mockRun,validateInput,validateRunOutput,readRunOutput,mockModel,runStatus} from '../src/model-contract.ts';
const source=JSON.parse(readFileSync(new URL('./fixtures/runs/input.json',import.meta.url),'utf8'));
test('both original GitHub runs records validate without an output/profile',()=>{
  for(const file of ['llama.json','qwen.json']){
    const data=JSON.parse(readFileSync(new URL('./fixtures/runs/'+file,import.meta.url),'utf8'));
    const checked=validateRunOutput(validateInput(source),data);
    assert.equal(checked.review_results.filter(x=>x.status==='ok').length,6);
    assert.equal(checked.profile_status,'skipped');assert.equal(checked.output,undefined);assert.equal(runStatus(checked),'partial');
  }
});
test('all run states, missing profile output, and legacy rows remain readable',()=>{
  for(const scenario of ['skipped','partial','complete','profile_error','setup_error'] as const){const out=mockRun(source,scenario);validateRunOutput(source,out);assert.equal('output' in out,scenario==='complete');}
  assert.equal(readRunOutput(source,mockModel(source)).profile_status,'ok');
  const out=mockRun(source,'partial');
  assert.throws(()=>validateRunOutput(source,{...out,status:'ok'}));
  assert.throws(()=>validateRunOutput(source,{...out,output:null}));
  assert.throws(()=>validateRunOutput(source,{...out,window_id:'foreign'}));
  assert.throws(()=>validateRunOutput(source,{...out,review_results:[...out.review_results.slice(1),out.review_results[1]]}));
  const mismatch=JSON.parse(JSON.stringify(mockRun(source,'complete')));mismatch.output.review_analyses[0].sentiment='positive';assert.throws(()=>validateRunOutput(source,mismatch));
  const wrongEvidence=mockRun(source);const first=wrongEvidence.review_results[0];if(first.status==='ok')first.analysis.aspects=[{category:'TOPIC_IDEA',target:'x',sentiment:'neutral',evidence:'없는 원문 구절 12345'}];assert.throws(()=>validateRunOutput(source,wrongEvidence));
});
