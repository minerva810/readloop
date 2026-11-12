@echo off
cd /d "%~dp0"
set "READLOOP_OLLAMA_ENDPOINT=http://127.0.0.1:11434/api/chat"
set "READLOOP_LLM_TIMEOUT_SECONDS=240"
set "READLOOP_OLLAMA_THINK=0"
cd "analysis-source\readloop-analysis_api"
"..\..\.venv\Scripts\python.exe" -m uvicorn ai.api.app:app --host 127.0.0.1 --port 8000 --workers 1 --no-access-log
pause
