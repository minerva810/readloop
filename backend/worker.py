"""Outbound-only worker. Never put the Supabase secret key in Expo or a public server."""
import argparse
import json
import os
import time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from contracts import validate_response
from recommendation import NoRecommendationsError, recommend
from runtime_config import load_environment, settings, single_instance

ROOT=Path(__file__).resolve().parent
class ServiceError(Exception):
    pass

def http_json(url,payload=None,headers=None,timeout=30):
    data=None if payload is None else json.dumps(payload,ensure_ascii=False,allow_nan=False).encode()
    req=Request(url,data=data,headers={'Content-Type':'application/json',**(headers or {})})
    with urlopen(req,timeout=timeout) as response:
        raw=response.read(2_000_001)
        if len(raw)>2_000_000: raise ValueError('Response too large')
        return json.loads(raw)

def rpc(name,payload):
    url=os.environ['SUPABASE_URL'].rstrip('/')
    token=os.getenv('READLOOP_WORKER_TOKEN')
    key=os.environ['SUPABASE_PUBLISHABLE_KEY'] if token else os.environ['SUPABASE_SERVER_KEY']
    if not url.startswith('https://'): raise ValueError('Supabase requires HTTPS')
    headers={'apikey':key}
    # Modern sb_secret keys use apikey; only legacy JWT keys belong in Bearer.
    if key.count('.')==2: headers['Authorization']='Bearer '+key
    if token:
        action={'readloop_claim_job':'claim','readloop_finish_job':'finish','ping':'ping'}[name]
        headers['Authorization']='Bearer '+token
        return http_json(url+'/functions/v1/readloop-worker',{'action':action,'payload':payload},headers)
    return http_json(url+'/rest/v1/rpc/'+name,payload,headers)

def analyze(request):
    endpoint=os.getenv('READLOOP_ANALYSIS_URL','http://127.0.0.1:8000').rstrip('/')
    from urllib.parse import urlparse
    parsed=urlparse(endpoint)
    if parsed.hostname not in ('localhost','127.0.0.1','::1') and parsed.scheme!='https':
        raise ServiceError('원격 분석 서버는 HTTPS와 별도 접근 보호가 필요합니다.')
    try:
        raw=http_json(endpoint+'/v1/profiles/generate',request,timeout=570)
    except HTTPError as exc:
        messages={422:'분석 입력 규격을 확인해 주세요.',502:'모델 출력 검증에 실패했습니다. 설정을 확인한 뒤 다시 요청해 주세요.',503:'분석 모델이 꺼져 있거나 사용 중입니다.',504:'분석 시간이 초과되었습니다. 모델 설정을 확인해 주세요.'}
        specific={
            'MODEL_AUTH':'분석 API 인증에 실패했어요. 서버의 API 키를 확인해 주세요.',
            'MODEL_ACCESS':'분석 모델에 접근할 수 없어요. 모델 이름과 계정 권한을 확인해 주세요.',
            'MODEL_LIMIT':'분석 API 요청 한도 또는 잔액을 확인한 뒤 다시 시도해 주세요.',
            'MODEL_PROVIDER_ERROR':'분석 모델 서버가 요청을 처리하지 못했어요. 서버 설정을 확인해 주세요.',
            'MODEL_EVIDENCE_MISMATCH':'AI가 원문과 다른 근거 문장을 생성해 분석을 저장하지 못했습니다. 독후감은 보존되어 있어요. 다시 분석해 주세요.',
            'MODEL_OUTPUT_INCOMPLETE':'AI 응답이 끝나기 전에 출력 한도에 도달했습니다. 분석 서버의 처리 용량을 확인해 주세요.',
        }
        try:
            code=json.loads(exc.read(8192)).get('detail',{}).get('code')
            message=specific.get(code)
        except (ValueError,AttributeError,TypeError):
            message=None
        raise ServiceError(message or messages.get(exc.code,'분석 서버 오류가 발생했습니다.')) from None
    except (URLError,TimeoutError):
        raise ServiceError('분석 서버에 연결할 수 없습니다. ReadLoop 분석 서버를 확인해 주세요.') from None
    try:
        return validate_response(request,raw)
    except (ValueError,KeyError,TypeError):
        raise ServiceError('분석 결과의 사용자·기록·근거 또는 출력 형식이 맞지 않습니다.') from None

def process_once(kinds):
    # Refresh before claiming work, so a saved setting applies to the next job.
    load_environment()
    settings()
    job=rpc('readloop_claim_job',{'p_kinds':kinds})
    if not job: return False
    # Logs contain only opaque job ID/status, never texts, profiles, keys or API bodies.
    print('Processing',job['kind'],job['id'],flush=True)
    try:
        output=analyze(job['input']) if job['kind']=='analysis' else recommend(job['input'])
        if job['kind']=='recommendation':
            sources = [item.get('source') for item in output['items']]
            print('Recommendation result:', 'OpenAI', sources.count('openai'),
                  'other', len(sources)-sources.count('openai'), flush=True)
    except Exception as exc:
        message=str(exc) if isinstance(exc,(ServiceError,NoRecommendationsError)) else '처리에 실패했습니다. 서버 의존성·데이터·모델 설정을 확인해 주세요.'
        rpc('readloop_finish_job',{'p_id':job['id'],'p_lease':job['lease'],'p_error':message})
        print('Failed',job['id'],flush=True)
        return True
    # Never re-run inference after a transient DB completion error; retry this same result.
    for attempt in range(3):
        try:
            result=rpc('readloop_finish_job',{'p_id':job['id'],'p_lease':job['lease'],'p_output':output})
            print('Saved' if result.get('accepted') else 'Discarded stale result',job['id'],flush=True)
            return True
        except (HTTPError,URLError,TimeoutError):
            if attempt==2: raise ServiceError('결과 저장 연결 실패. 작업은 만료 후 다시 요청할 수 있습니다.') from None
            time.sleep(2*(attempt+1))
    return True

def main():
    load_environment()
    parser=argparse.ArgumentParser()
    parser.add_argument('--once',action='store_true')
    parser.add_argument('--kinds',default='analysis,recommendation')
    parser.add_argument('--check',action='store_true')
    parser.add_argument('--ready-file')
    parser.add_argument('--run-id')
    args=parser.parse_args()
    kinds=args.kinds.split(',')
    if any(k not in ('analysis','recommendation') for k in kinds): parser.error('Unknown kind')
    if args.check:
        try:
            if os.getenv('READLOOP_WORKER_TOKEN'):
                rpc('ping',{})
                print('Supabase worker: connected')
            else:
                print('Supabase server key:', 'configured' if os.getenv('SUPABASE_SERVER_KEY') else 'missing')
        except Exception: print('Supabase worker: connection failed')
        try:
            http_json(os.getenv('READLOOP_ANALYSIS_URL','http://127.0.0.1:8000').rstrip('/')+'/health',timeout=5)
            print('Analysis API: reachable (model readiness not guaranteed)')
        except Exception: print('Analysis API: not reachable')
        print('Recommendation mode:',os.getenv('READLOOP_RECOMMENDER_MODE','score'))
        print('Recommendation settings:',json.dumps(settings()))
        return
    if not os.getenv('SUPABASE_URL') or not (os.getenv('SUPABASE_SERVER_KEY') or os.getenv('READLOOP_WORKER_TOKEN')):
        parser.error('Set Supabase URL and worker credential in backend/.env')
    with single_instance(47471, 'ReadLoop worker'):
        active_settings = settings()
        print('Worker settings:',json.dumps(active_settings),flush=True)
        if args.ready_file:
            path=Path(args.ready_file)
            temporary=path.with_suffix('.tmp')
            temporary.write_text(json.dumps({'pid':os.getpid(),'run_id':args.run_id,**active_settings}),encoding='utf-8')
            temporary.replace(path)
        while True:
            try: found=process_once(kinds)
            except Exception:
                print('DB connection or configuration failure; retrying without logging private data.',flush=True)
                found=False
            if args.once: break
            if not found: time.sleep(5)

if __name__=='__main__':
    main()
