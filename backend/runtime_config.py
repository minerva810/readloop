"""Local backend configuration and process ownership. Never log credentials."""
import os
import re
import socket
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load_environment():
    # This local application's .env is authoritative, including over values inherited
    # from an older launcher. Environment-only deployment still works without a file.
    path = ROOT / '.env'
    if path.exists():
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                key, value = line.split('=', 1)
                key = key.strip()
                if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', key):
                    os.environ[key] = value.strip().strip('"').strip("'")


ANALYSIS_ROOT = ROOT / "analysis-source" / "readloop-analysis_api"


def analysis_settings():
    # Relative paths are resolved from the analysis package for both Windows launchers.
    import json
    file = ANALYSIS_ROOT / os.environ.get("READLOOP_CONFIG", "ai/analysis/configs/openai.json")
    try:
        llm = json.loads(file.read_text(encoding="utf-8-sig"))["llm"]
        provider, model = llm["provider"], llm["model"]
    except (OSError, ValueError, KeyError, TypeError):
        raise RuntimeError("Check READLOOP_CONFIG in backend/.env.") from None
    if provider == "chat_completions":
        if (llm.get("endpoint") != "https://api.openai.com/v1/chat/completions"
                or llm.get("endpoint_env") or llm.get("api_key_env") != "OPENAI_API_KEY"):
            raise RuntimeError("Select the direct OpenAI configuration for analysis.")
        if not os.getenv("OPENAI_API_KEY", "").strip():
            raise RuntimeError("Set OPENAI_API_KEY in backend/.env for analysis.")
    elif provider != "ollama":
        raise RuntimeError("Unsupported analysis provider.")
    return {"provider": provider, "model": model, "config": str(file.resolve())}


def analysis_environment(options):
    env = os.environ.copy()
    env.update(READLOOP_CONFIG=options["config"], READLOOP_LLM_TIMEOUT_SECONDS="240")
    if options["provider"] == "ollama":
        env.update(READLOOP_OLLAMA_THINK="0", READLOOP_OLLAMA_ENDPOINT="http://127.0.0.1:11434/api/chat")
    for name in ("SUPABASE_SERVER_KEY", "READLOOP_WORKER_TOKEN", "SUPABASE_PUBLISHABLE_KEY"):
        env.pop(name, None)
    return env


def openai_enabled():
    value = os.getenv('READLOOP_USE_OPENAI', '0').strip().lower()
    if value not in ('0', '1', 'false', 'true', 'no', 'yes', 'off', 'on'):
        raise RuntimeError('READLOOP_USE_OPENAI must be 0 or 1 in backend/.env.')
    return value in ('1', 'true', 'yes', 'on')


def settings():
    mode = os.getenv('READLOOP_RECOMMENDER_MODE', 'score')
    if mode not in ('score', 'embedding'):
        raise RuntimeError('READLOOP_RECOMMENDER_MODE must be score or embedding.')
    enabled = openai_enabled()
    if enabled and not os.getenv('OPENAI_API_KEY', '').strip():
        raise RuntimeError('OpenAI is enabled but OPENAI_API_KEY is missing in backend/.env.')
    model = os.getenv('OPENAI_RERANK_MODEL', 'gpt-4o-mini').strip()
    if not re.fullmatch(r'[A-Za-z0-9_.:-]{1,100}', model):
        raise RuntimeError('OPENAI_RERANK_MODEL is invalid.')
    return {'mode': mode, 'openai_enabled': enabled, 'model': model}


@contextmanager
def single_instance(port, label):
    # One worker per PC, even when another copy of the project is launched.
    # OS releases the socket after crashes; no stale PID-file lock to remove.
    guard = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        if os.name == 'nt':
            guard.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            guard.bind(('127.0.0.1', port))
            guard.listen(1)
        except OSError:
            raise RuntimeError(f'{label} is already running or its local lock port is occupied. Close the existing ReadLoop server first.') from None
        yield
    finally:
        guard.close()
