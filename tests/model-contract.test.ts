import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, mockRun, validateInput, validateOutput, validateRunOutput } from '../src/model-contract.ts';
import { PGlite } from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
const fixture=()=>({user_id:'a',window_id:'w',reviews:Array.from({length:7},(_,i)=>({review_id:String(i),title:'책',author:'작가',date:'2026-01-01',rating:4,page_range:{start:1,end:10},review:'인물의 선택을 보면서 내 경험을 다시 생각하게 되었다.'}))});
test('GitHub contract preserves IDs, body-only inference boundaries and rejects malformed outputs',()=>{
  const input=fixture(),output=mockModel(input);assert.equal(output.review_analyses.length,7);assert.deepEqual(validateOutput(input,output),output);
  assert.throws(()=>validateInput({...input,reviews:input.reviews.slice(1)}));
  assert.throws(()=>validateInput({...input,reviews:input.reviews.map((r,i)=>i===0?{...r,user_id:'someone-else'}:r)}));
  assert.throws(()=>validateOutput(input,{...output,user_id:'other'}));
  assert.throws(()=>validateOutput(input,{...output,review_analyses:output.review_analyses.map(r=>({...r,sentiment:'unknown'}))}));
  const wrong=structuredClone(output);wrong.review_analyses[0].aspects=[{category:'TOPIC_IDEA',sentiment:'neutral',target:'대상',evidence:'원문에 없는 근거'}];assert.throws(()=>validateOutput(input,wrong));
  assert.throws(()=>validateInput({...input,reviews:input.reviews.map(r=>({...r,page_range:{start:0,end:10}}))}));
  const changed=fixture();changed.reviews.forEach(r=>r.rating=1);assert.deepEqual(mockModel(changed),output,'mock must not convert rating into sentiment');
});
test('model bridge atomically stores seven outputs, isolates users, prevents duplicates and erases copied text',async()=>{
  const db=new PGlite(),alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222';
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,public to anon,authenticated,service_role;insert into auth.users values('${alice}'),('${bob}');`);
    for(const file of ['schema.sql','model-bridge.sql','model-erasure.sql','runs-format.sql'])await db.exec(readFileSync(new URL('../supabase/'+file,import.meta.url),'utf8'));
    const rpc=async(user:string,action:string,p:unknown={},model=false)=>(await db.query<{v:any}>(`select public.${model?'readloop_model':'readloop_mutate'}($1,$2,$3::jsonb) v`,[user,action,JSON.stringify(p)])).rows[0].v;
    await rpc(alice,'snapshot');await rpc(bob,'snapshot');
    await rpc(alice,'profile',{name:'',age_range:'',gender:'',favorite_genres:[],ai_consent:true});
    const book=await rpc(alice,'add-book',{book:{isbn:'manual-test',title:'테스트 도서',author:'테스트 작가',pages:100}});
    const rows=[];
    for(let i=0;i<6;i++) rows.push(await rpc(alice,'save-reflection',{user_book_id:book.id,day:'2026-01-01',rating:4,start_page:0,end_page:10,body:'원본 독서 기록입니다. 오래 기억에 남았습니다.',total_pages:100}));
    await assert.rejects(rpc(alice,'prepare',{},true),/7개/);
    rows.push(await rpc(alice,'save-reflection',{user_book_id:book.id,day:'2026-01-01',rating:4,start_page:0,end_page:20,body:'일곱 번째 원본 독서 기록입니다.',total_pages:100}));
    const run=await rpc(alice,'prepare',{},true);validateInput(run.input);assert.equal(run.input.reviews[0].page_range.start,1);
    await assert.rejects(rpc(alice,'prepare',{},true));await assert.rejects(rpc(bob,'finish',{id:run.id,output:mockRun(run.input)},true));
    let result=await rpc(alice,'finish',{id:run.id,output:mockRun(run.input,'partial')},true);assert.equal(result.status,'partial');assert.equal((await rpc(alice,'snapshot')).reflections.filter((r:any)=>r.status==='completed').length,6);
    assert.equal((await rpc(alice,'snapshot')).reflections.filter((r:any)=>r.status==='failed').length,1);
    assert.equal(result.output.output,undefined);validateRunOutput(run.input,result.output);
    await assert.rejects(rpc(alice,'finish',{id:run.id,output:mockRun(run.input)},true));
    await assert.rejects(rpc(bob,'prepare',{retry_id:run.id},true));
    await rpc(alice,'prepare',{retry_id:run.id},true);
    result=await rpc(alice,'finish',{id:run.id,output:mockRun(run.input,'profile_error')},true);assert.equal(result.status,'partial');assert.equal((await rpc(alice,'snapshot')).reflections.filter((r:any)=>r.status==='completed').length,7);
    await rpc(alice,'prepare',{retry_id:run.id},true);await rpc(alice,'fail',{id:run.id},true);
    assert.equal((await rpc(alice,'snapshot')).reflections.filter((r:any)=>r.status==='completed').length,7,'transport failure must preserve existing successes');
    await rpc(alice,'prepare',{retry_id:run.id},true);
    result=await rpc(alice,'finish',{id:run.id,output:mockRun(run.input,'complete')},true);assert.equal(result.status,'completed');
    await db.exec(`set role authenticated;set request.jwt.claim.sub='${bob}';`);assert.equal((await db.query('select * from public.model_runs')).rows.length,0);await assert.rejects(db.query("select public.readloop_model($1,'prepare','{}')",[alice]));await db.exec('reset role;');
    await rpc(alice,'delete-reflection',{id:rows[0].id});assert.equal((await db.query('select * from public.model_runs')).rows.length,0);
    await rpc(alice,'clear-data');assert.equal((await rpc(alice,'snapshot')).reflections.length,0);
  }finally{await db.close();}
});
