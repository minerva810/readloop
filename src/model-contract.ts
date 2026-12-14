// Matches ai_analysis/ai/analysis/schemas/{input_schema,output_schema,taxonomy_v1}.py.
// Transport metadata is kept outside these objects.
export const sentiments = ['positive', 'neutral', 'negative', 'mixed'] as const;
export const emotions = ['Joy','Interest','Surprise','Sadness','Anger_Disgust','Fear_Anxiety','Empathy','Disappointment_Boredom'] as const;
export const aspectCategories = ['TOPIC_IDEA','PERSON_CHARACTER','EVENT_EXAMPLE','ARGUMENT_INFORMATION','SETTING_CONTEXT','STYLE_EXPRESSION','AUTHOR_INTENT','STRUCTURE_PACING','DIFFICULTY'] as const;
export const responseCategories = ['INSIGHT_LEARNING','AGREEMENT','DISAGREEMENT','QUESTION_CONFUSION','SELF_REFLECTION','APPLICATION_INTENTION'] as const;
export type ReviewInput = { review_id:string; title:string; author:string; page_range:{start:number;end:number}; date:string; rating:number; review:string; user_id?:string|null; book_id?:string|null };
export type ModelInput = {user_id:string;window_id:string;reviews:ReviewInput[]};
export type ReviewAnalysis = {review_id:string;sentiment:typeof sentiments[number];emotions:typeof emotions[number][];aspects:{category:typeof aspectCategories[number];target:string;sentiment:typeof sentiments[number];evidence:string}[];reader_responses:{category:typeof responseCategories[number];evidence:string}[]};
export type PreferenceProfile = {preferred_aspects:string[];disliked_aspects:string[];preferred_topics:string[];preferred_emotions:typeof emotions[number][];summary:string};
export type ModelOutput = {user_id:string;window_id:string;review_analyses:ReviewAnalysis[];preference_profile:PreferenceProfile};
export type RunError = {type:string;message:string};
export type ReviewRunResult = {review_id:string;latency_seconds?:number} & ({status:'ok';analysis:ReviewAnalysis}|{status:'error';error:RunError});
export type RunOutput = {user_id:string;window_id:string;metadata:Record<string,unknown>;status:'ok'|'error';review_results:ReviewRunResult[];profile_status:'ok'|'error'|'skipped';latency_seconds:number;llm_calls:Record<string,unknown>[];output?:ModelOutput;profile_error?:RunError;setup_error?:RunError};
export type MockScenario = 'skipped'|'partial'|'complete'|'profile_error'|'setup_error';
export type ModelRun = {id:string;status:'processing'|'completed'|'partial'|'failed';mode:'mock';input:ModelInput;output:RunOutput|ModelOutput|null;created_at:string;error:string|null};
function requireValue(ok:unknown, message:string):asserts ok {if(!ok) throw new Error(message);}
function object(value:any,keys:string[],optional:string[]=[]){ requireValue(value && typeof value==='object'&&!Array.isArray(value),'객체 형식이 필요합니다.'); requireValue(keys.every(k=>k in value)&&Object.keys(value).every(k=>keys.includes(k)||optional.includes(k)),'모델 필드 구성이 올바르지 않습니다.'); }
function text(value:any,empty=false){requireValue(typeof value==='string'&&(empty||value.trim().length>0),'문자열 형식이 올바르지 않습니다.');}
function list(value:any,allowed?:readonly string[]){requireValue(Array.isArray(value),'배열 형식이 필요합니다.'); for(const v of value){text(v,true);if(allowed)requireValue(allowed.includes(v),'허용되지 않은 모델 분류입니다.');}}
export function validateInput(value:unknown):ModelInput {
  const v=value as ModelInput; object(v,['user_id','window_id','reviews']);text(v.user_id);text(v.window_id);
  requireValue(Array.isArray(v.reviews)&&v.reviews.length===7,'같은 사용자의 독서 기록 7개가 필요합니다.');
  const ids=new Set<string>();
  for(const r of v.reviews){
    object(r,['review_id','title','author','page_range','date','rating','review'],['user_id','book_id']);text(r.review_id);text(r.review);text(r.title,true);text(r.author,true);
    requireValue(!ids.has(r.review_id),'기록 ID가 중복되었습니다.');ids.add(r.review_id);
    requireValue(r.user_id==null||r.user_id===v.user_id,'사용자가 다른 기록입니다.');if(r.book_id!=null)text(r.book_id,true);
    object(r.page_range,['start','end']);requireValue(Number.isInteger(r.page_range.start)&&Number.isInteger(r.page_range.end)&&r.page_range.start>=1&&r.page_range.end>=r.page_range.start,'분석 페이지는 1 이상이어야 합니다.');
    requireValue(typeof r.rating==='number'&&Number.isFinite(r.rating)&&r.rating>=0&&r.rating<=5,'별점 범위 오류');
    requireValue(typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&!Number.isNaN(Date.parse(r.date))&&new Date(r.date).toISOString().slice(0,10)===r.date,'날짜 형식 오류');
  }return v;
}
export function validateOutput(input:ModelInput,value:unknown):ModelOutput {
  validateInput(input);const v=value as ModelOutput;object(v,['user_id','window_id','review_analyses','preference_profile']);
  requireValue(v.user_id===input.user_id&&v.window_id===input.window_id,'분석 결과의 사용자 또는 묶음 ID가 다릅니다.');
  requireValue(Array.isArray(v.review_analyses)&&v.review_analyses.length===7,'분석 결과는 정확히 7개여야 합니다.');
  const seen=new Set<string>();
  for(const r of v.review_analyses){
    object(r,['review_id','sentiment','emotions','aspects','reader_responses']);
    const source=input.reviews.find(x=>x.review_id===r.review_id);requireValue(source&&!seen.has(r.review_id),'결과의 기록 ID가 잘못되었습니다.');seen.add(r.review_id);
    requireValue(sentiments.includes(r.sentiment),'감성 분류 오류');list(r.emotions,emotions);requireValue(new Set(r.emotions).size===r.emotions.length,'감정 중복 오류');
    requireValue(Array.isArray(r.aspects)&&Array.isArray(r.reader_responses),'분석 배열 오류');
    for(const a of r.aspects){object(a,['category','target','sentiment','evidence']);text(a.target);text(a.evidence);requireValue(aspectCategories.includes(a.category)&&sentiments.includes(a.sentiment)&&source.review.trim().includes(a.evidence),'작품 요소 또는 원문 근거 오류');}
    for(const a of r.reader_responses){object(a,['category','evidence']);text(a.evidence);requireValue(responseCategories.includes(a.category)&&source.review.trim().includes(a.evidence),'독자 반응 또는 원문 근거 오류');}
  }
  const p=v.preference_profile;object(p,['preferred_aspects','disliked_aspects','preferred_topics','preferred_emotions','summary']);
  list(p.preferred_aspects);list(p.disliked_aspects);list(p.preferred_topics);list(p.preferred_emotions,emotions);text(p.summary);
  return v;
}
export function mockModel(input:ModelInput):ModelOutput {
  validateInput(input);
  // Deliberately neutral fixtures: do not pretend keywords or ratings are model inference.
  return validateOutput(input,{user_id:input.user_id,window_id:input.window_id,
    review_analyses:input.reviews.map(r=>({review_id:r.review_id,sentiment:'neutral',emotions:[],aspects:[],reader_responses:[]})),
    preference_profile:{preferred_aspects:[],disliked_aspects:[],preferred_topics:[],preferred_emotions:[],summary:'입출력 연결 확인용 모의 결과입니다. 7개 기록을 정상적으로 전달받았습니다. 실제 모델을 실행하지 않아 취향을 추론하지 않았습니다.'}});
}

// GitHub run.py JSONL record, including partial failures and absent service output.
export function validateRunOutput(input:ModelInput,value:unknown):RunOutput {
  validateInput(input);const v=value as RunOutput;
  object(v,['user_id','window_id','metadata','status','review_results','profile_status','latency_seconds','llm_calls'],['output','profile_error','setup_error']);
  requireValue(v.user_id===input.user_id&&v.window_id===input.window_id,'실행 결과의 사용자 또는 묶음 ID가 다릅니다.');
  requireValue(v.metadata&&typeof v.metadata==='object'&&!Array.isArray(v.metadata)&&v.metadata.format_version===2,'runs format_version 2가 필요합니다.');
  requireValue(v.status==='ok'||v.status==='error','실행 상태 오류');
  requireValue(['ok','error','skipped'].includes(v.profile_status),'취향 집계 상태 오류');
  const duration=(n:unknown)=>requireValue(typeof n==='number'&&Number.isFinite(n)&&n>=0,'실행 시간 오류');
  duration(v.latency_seconds);requireValue(Array.isArray(v.llm_calls)&&v.llm_calls.every(x=>x&&typeof x==='object'&&!Array.isArray(x)),'호출 로그 형식 오류');
  requireValue(Array.isArray(v.review_results)&&v.review_results.length===7,'기록별 실행 결과 7개가 필요합니다.');
  const seen=new Set<string>(), baseline=mockModel(input);
  const error=(e:RunError)=>{object(e,['type','message']);text(e.type);text(e.message,true);};
  for(const r of v.review_results){
    requireValue(r.status==='ok'||r.status==='error','기록별 실행 상태 오류');
    object(r,['review_id','status',r.status==='ok'?'analysis':'error'],['latency_seconds']);
    requireValue(input.reviews.some(x=>x.review_id===r.review_id)&&!seen.has(r.review_id),'실행 결과 기록 ID 중복 또는 불일치');seen.add(r.review_id);
    if(r.latency_seconds!==undefined)duration(r.latency_seconds);
    if(r.status==='ok'){
      requireValue(r.analysis?.review_id===r.review_id,'내부 분석의 기록 ID가 다릅니다.');
      baseline.review_analyses[baseline.review_analyses.findIndex(x=>x.review_id===r.review_id)]=r.analysis;
    }else error(r.error);
  }
  validateOutput(input,baseline); // Validate labels and exact source evidence for successful reviews.
  const failures=v.review_results.filter(x=>x.status==='error').length;
  requireValue(v.status===(failures||v.profile_status==='error'||v.setup_error?'error':'ok'),'전체 실행 상태와 개별 결과가 다릅니다.');
  if(failures)requireValue(v.profile_status==='skipped','개별 실패 시 집계는 생략되어야 합니다.');
  if(v.profile_status==='ok'){
    requireValue(!failures&&v.output!==undefined&&!v.profile_error&&!v.setup_error,'집계 성공 결과가 필요합니다.');
    const output=validateOutput(input,v.output);
    const stable=(x:any):string=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
    for(const r of output.review_analyses)requireValue(stable(r)===stable(baseline.review_analyses.find(x=>x.review_id===r.review_id)),'최종 출력과 개별 분석이 다릅니다.');
  }else requireValue(v.output===undefined,'집계 미완료 시 output 필드는 없어야 합니다.');
  if(v.profile_status==='error'){requireValue(!failures&&v.profile_error!==undefined,'집계 오류 상세가 필요합니다.');error(v.profile_error!);}else requireValue(v.profile_error===undefined,'집계 오류 상태가 아닙니다.');
  if(v.setup_error){error(v.setup_error);requireValue(failures===7&&v.profile_status==='skipped','설정 실패는 전체 기록 오류여야 합니다.');}
  return v;
}
export function mockRun(input:ModelInput,scenario:MockScenario='skipped'):RunOutput {
  requireValue(['skipped','partial','complete','profile_error','setup_error'].includes(scenario),'지원하지 않는 모의 상황입니다.');
  const service=mockModel(input),setup={type:'MockSetupError',message:'연결 검증용 설정 실패입니다. 실제 모델은 실행하지 않았습니다.'};
  const records:ReviewRunResult[]=service.review_analyses.map((analysis,i)=>scenario==='setup_error'||scenario==='partial'&&i===6
    ?{review_id:analysis.review_id,status:'error',error:scenario==='setup_error'?setup:{type:'MockReviewError',message:'연결 검증용 개별 실패입니다. 원문은 보존됩니다.'},latency_seconds:0}
    :{review_id:analysis.review_id,status:'ok',analysis,latency_seconds:0});
  return validateRunOutput(input,{user_id:input.user_id,window_id:input.window_id,
    metadata:{format_version:2,experiment:'readloop-mock',started_at:new Date().toISOString(),input_format:'windows',mock:true,config:{aggregate_profile:['complete','profile_error'].includes(scenario)},retries:0},
    status:['partial','profile_error','setup_error'].includes(scenario)?'error':'ok',review_results:records,
    profile_status:scenario==='complete'?'ok':scenario==='profile_error'?'error':'skipped',latency_seconds:0,llm_calls:[],
    ...(scenario==='complete'?{output:service}:{}),...(scenario==='profile_error'?{profile_error:{type:'MockProfileError',message:'연결 검증용 집계 실패입니다. 개별 성공 결과는 보존됩니다.'}}:{}),...(scenario==='setup_error'?{setup_error:setup}:{})});
}
export function runStatus(v:RunOutput):'completed'|'partial'|'failed'{return v.status==='ok'?'completed':v.review_results.some(r=>r.status==='ok')?'partial':'failed';}
export function readRunOutput(input:ModelInput,value:RunOutput|ModelOutput):RunOutput {
  if('review_results' in value)return validateRunOutput(input,value);
  const old=validateOutput(input,value);
  return validateRunOutput(input,{user_id:old.user_id,window_id:old.window_id,metadata:{format_version:2,experiment:'legacy-service-output',migrated:true},status:'ok',review_results:old.review_analyses.map(analysis=>({review_id:analysis.review_id,status:'ok',analysis})),profile_status:'ok',output:old,latency_seconds:0,llm_calls:[]});
}
