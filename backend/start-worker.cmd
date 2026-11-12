@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run setup.cmd first.
  pause
  exit /b 1
)
set "HF_HOME=%~dp0.model-cache\huggingface"
set "HF_HUB_DISABLE_SYMLINKS_WARNING=1"
".venv\Scripts\python.exe" worker.py
pause
