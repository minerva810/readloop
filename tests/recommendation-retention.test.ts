import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222';

test('saved recommendations survive ordinary edits; only completed analysis offers a persistent choice', async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth,public to anon,authenticated,service_role;
   insert into auth.users values('${alice}'),('${bob}');`);
  for(const file of ['schema.sql','model-bridge.sql','model-erasure.sql','runs-format.sql','ai-integration.sql','ai-mutations.sql','delete-book.sql','recommendation-retention.sql'])
   await db.exec(readFileSync(new URL('../supabase/'+file,import.meta.url),'utf8'));
  const q=async(sql:string,args:any[]=[]) => (await db.query<{x:any}>(sql,args)).rows[0]?.x;
  const mutate=(user:string,action:string,p:any={})=>q('select public.readloop_mutate($1,$2,$3::jsonb) x',[user,action,JSON.stringify(p)]);
  const snapshot=()=>mutate(alice,'snapshot');
  const enqueue=(kind:string)=>q('select public.readloop_enqueue($1,$2) x',[alice,kind]);
  const claim=()=>q('select public.readloop_claim_job() x');
  const finish=(job:any,out:any,error:string|null=null)=>q('select public.readloop_finish_job($1,$2,$3::jsonb,$4) x',[job.id,job.lease,JSON.stringify(out),error]);
  const profile={name:'독자',age_range:'20대',gender:'여성',favorite_genres:['소설'],ai_consent:true};
  await mutate(alice,'profile',profile);await mutate(bob,'profile',profile);
  const book={isbn:'9780000000001',title:'추천 도서',author:'테스트',genre:'소설',pages:100,publisher:'',published:'',description:'',thumbnail:''};
  const items=[{book,reason:'저장된 추천 이유',source:'openai'}];
  await db.query('insert into public.catalog values($1,$2)',[book.isbn,JSON.stringify(book)]);
  await db.query('insert into public.recommendations(user_id,items) values($1,$2)',[alice,JSON.stringify(items)]);
  for(const change of [{age_range:'30대'},{gender:'남성'},{name:'변경'},{favorite_genres:['과학']}]) {
   await mutate(alice,'profile',{...profile,...change});
   assert.deepEqual((await snapshot()).recommendations,items);
   assert.equal((await snapshot()).recommendation_prompt_job,null);
   assert.equal((await snapshot()).profile.recommendation_prompt_job,undefined);
  }
  const row=await mutate(alice,'add-book',{book:{...book,isbn:'9780000000002'}});
  const records=async()=>{for(let i=0;i<7;i++) await mutate(alice,'save-reflection',{user_book_id:row.id,day:'2026-01-01',body:`테스트 독서 기록 ${i} 입니다.`,rating:4,start_page:0,end_page:10,total_pages:100});};
  const analyze=async()=>{
   await records(); await enqueue('analysis'); const job=await claim();
   assert.deepEqual((await snapshot()).recommendations,items);
   const out={user_id:alice,review_analyses:job.input.reviews.map((r:any)=>({review_id:r.review_id,book_id:r.book_id,analysis:{summary:'개별 요약'}})),profile:{user_id:alice,summary:'갱신된 취향'},batch_summary:{preferred_topics:['성장'],preferred_aspects:[],disliked_aspects:[],preferred_emotions:[],summary:'새 취향'},metadata:{provider:'ollama',model:'test',taxonomy_version:2}};
   assert.equal((await finish(job,out)).status,'succeeded');return job;
  };
  const first=await analyze();
  assert.deepEqual((await snapshot()).recommendations,items);
  assert.equal((await snapshot()).recommendation_prompt_job,first.id);
  await assert.rejects(mutate(bob,'review-recommendations',{analysis_job_id:first.id,decision:'reset'}));
  await mutate(alice,'review-recommendations',{analysis_job_id:first.id,decision:'keep'});
  assert.equal((await snapshot()).recommendation_prompt_job,null);
  assert.deepEqual((await snapshot()).recommendations,items);
  await mutate(alice,'profile',profile);
  assert.equal((await snapshot()).recommendation_prompt_job,null);
  const second=await analyze();
  await assert.rejects(mutate(alice,'review-recommendations',{analysis_job_id:first.id,decision:'reset'}));
  assert.equal((await snapshot()).recommendation_prompt_job,second.id);
  await enqueue('recommendation');const inflight=await claim();
  await mutate(alice,'review-recommendations',{analysis_job_id:second.id,decision:'reset'});
  assert.deepEqual((await snapshot()).recommendations,[]);
  assert.equal((await snapshot()).recommendation_prompt_job,null);
  assert.equal((await finish(inflight,{items:[{isbn:book.isbn,reason:'late',source:'openai'}]})).accepted,false);
  // With no old recommendations, another analysis must not ask to reset anything.
  await records(); await enqueue('analysis'); const empty=await claim();
  await finish(empty,{user_id:alice,review_analyses:empty.input.reviews.map((r:any)=>({review_id:r.review_id,book_id:r.book_id,analysis:{summary:'요약'}})),profile:{user_id:alice,summary:'취향'},batch_summary:{},metadata:{taxonomy_version:2}});
  assert.equal((await snapshot()).recommendation_prompt_job,null);
  await enqueue('recommendation');const fresh=await claim();
  assert.equal((await finish(fresh,{items:[{isbn:book.isbn,reason:'새 이유',source:'openai'}]})).status,'succeeded');
  assert.equal((await snapshot()).recommendations[0].reason,'새 이유');
  // Failed analysis does not prompt; explicit consent withdrawal still erases derived data.
  await records();await enqueue('analysis');const failed=await claim();await finish(failed,null,'분석 실패');
  assert.equal((await snapshot()).recommendation_prompt_job,null);
  assert.equal((await snapshot()).recommendations.length,1);
  await mutate(alice,'profile',{...profile,ai_consent:false});
  assert.deepEqual((await snapshot()).recommendations,[]);
  await db.exec('set role authenticated');
  await assert.rejects(mutate(alice,'review-recommendations',{analysis_job_id:second.id,decision:'keep'}));
 } finally {await db.close();}
});
