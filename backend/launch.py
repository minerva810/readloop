"""Keep this console open. Ctrl+C stops only child processes started by this launcher."""
import os
import json
import shutil
import subprocess
import sys
import time
import uuid
from pathlib import Path
from worker import load_environment, http_json, rpc
from runtime_config import ANALYSIS_ROOT, analysis_environment, analysis_settings, settings, single_instance

ROOT=Path(__file__).resolve().parent
children=[]
logs=[]
def alive(url):
    try: return http_json(url,timeout=3)
    except Exception: return None

def start(command,cwd,name,env=None):
    log=(ROOT/'logs'/f'{name}.log').open('a',encoding='utf-8')
    logs.append(log)
    child=subprocess.Popen(command,cwd=cwd,env=env or os.environ.copy(),stdout=log,stderr=log,
                           creationflags=subprocess.CREATE_NO_WINDOW if os.name=='nt' else 0)
    children.append(child)
    return child

def wait_ready(url,child):
    for _ in range(60):
        if alive(url): return
        if child.poll() is not None: break
        time.sleep(.5)
    raise RuntimeError('Service startup failed. See backend/logs.')

def ensure_ollama():
    if not alive('http://127.0.0.1:11434/api/tags'):
        portable=ROOT.parents[2]/'work/ollama/runtime/ollama.exe'
        executable=str(portable) if portable.exists() else shutil.which('ollama')
        if not executable: raise RuntimeError('Install Ollama first: https://ollama.com/download/windows')
        env=os.environ.copy()
        env.update(OLLAMA_HOST='127.0.0.1:11434',OLLAMA_NO_CLOUD='1')
        if portable.exists(): env['OLLAMA_MODELS']=str(ROOT.parents[2]/'work/ollama/models')
        child=start([executable,'serve'],ROOT,'ollama',env)
        wait_ready('http://127.0.0.1:11434/api/tags',child)
    tags=http_json('http://127.0.0.1:11434/api/tags')['models']
    if not any(m['name']=='qwen3:8b' for m in tags):
        print('Downloading qwen3:8b (about 5.2 GB). This may take several minutes.',flush=True)
        http_json('http://127.0.0.1:11434/api/pull',{'model':'qwen3:8b','stream':False},timeout=1800)


def check_analysis_server(health, options):
    if not health or (health.get('analysis_contract'), health.get('analysis_revision')) != ('2.1', '0276ea0'):
        raise RuntimeError('Incompatible analysis API. Close the existing analysis server and try again.')
    if any(health.get(k) != options[k] for k in ('provider', 'model')):
        raise RuntimeError('Analysis model mismatch. Close the existing analysis server and try again.')


def ensure_analysis_server(options):
    health_url = 'http://127.0.0.1:8000/health'
    health = alive(health_url)
    if health is None:
        if options['provider'] == 'ollama':
            ensure_ollama()
        child = start([sys.executable, '-m', 'uvicorn', 'ai.api.app:app', '--host', '127.0.0.1',
                       '--port', '8000', '--workers', '1', '--no-access-log'],
                      ANALYSIS_ROOT, 'analysis-api', analysis_environment(options))
        wait_ready(health_url, child)
        health = alive(health_url)
    check_analysis_server(health, options)
    print('Analysis API ready:', options['provider'], options['model'], flush=True)


def main():
    load_environment()
    analysis=analysis_settings()
    expected=settings()
    print('Recommendation settings:',json.dumps(expected),flush=True)
    with single_instance(47471, 'ReadLoop worker'):
        pass
    (ROOT/'logs').mkdir(exist_ok=True)
    os.environ.setdefault('HF_HOME',str(ROOT/'.model-cache/huggingface'))
    os.environ.setdefault('HF_HUB_DISABLE_SYMLINKS_WARNING','1')
    os.environ['PYTHONUTF8']='1'
    print('Checking Supabase worker connection...',flush=True)
    if os.getenv('READLOOP_WORKER_TOKEN'):
        rpc('ping',{})
    else:
        rpc('readloop_search_catalog',{'p_query':'__startup_probe__'})
    ensure_analysis_server(analysis)
    ready_file=ROOT/'logs/worker-status.json'
    run_id=uuid.uuid4().hex
    worker_log='worker-'+run_id[:12]
    child=start([sys.executable,'worker.py','--ready-file',str(ready_file),'--run-id',run_id],ROOT,worker_log)
    print('Worker log:',str(ROOT/'logs'/f'{worker_log}.log'),flush=True)
    for _ in range(60):
        if child.poll() is not None:
            raise RuntimeError('Worker startup failed. Check the worker log path printed above.')
        try:
            state=json.loads(ready_file.read_text(encoding='utf-8'))
        except (OSError,ValueError):
            state={}
        # Windows venv redirectors may have a different PID from their Python child.
        if state.get('run_id')==run_id:
            if any(state.get(key)!=value for key,value in expected.items()):
                raise RuntimeError('Worker settings changed during startup. Start the backend again.')
            print('Worker confirmed:',json.dumps(expected),flush=True)
            break
        time.sleep(.5)
    else:
        raise RuntimeError('Worker did not become ready. Check the worker log path printed above.')
    print('ReadLoop backend is ready. Open start-expo.cmd to run the app.',flush=True)
    print('Keep this window open. Press Ctrl+C to stop this launcher.',flush=True)
    while child.poll() is None: time.sleep(1)
    raise RuntimeError('Worker stopped. Check the worker log path printed above.')

if __name__=='__main__':
    exit_code=0
    guard=single_instance(47470, 'ReadLoop launcher')
    entered=False
    try:
        guard.__enter__()
        entered=True
        main()
    except KeyboardInterrupt: print('Stopping owned processes...')
    except Exception as exc:
        # No credentials or HTTP bodies are printed.
        print(str(exc) if isinstance(exc,RuntimeError) else 'Startup failed. Check backend/.env and backend/logs.')
        exit_code=1
    finally:
        for child in reversed(children):
            if child.poll() is None: child.terminate()
        for child in reversed(children):
            try: child.wait(timeout=5)
            except subprocess.TimeoutExpired: child.kill()
        for log in logs: log.close()
        if entered: guard.__exit__(None,None,None)
    sys.exit(exit_code)
