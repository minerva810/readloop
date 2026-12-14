@echo off
cd /d "%~dp0"
setlocal
set "READLOOP_PYTHON=%~dp0backend\.venv\Scripts\python.exe"
if not exist "%READLOOP_PYTHON%" if exist "%~dp0..\readloop\backend\.venv\Scripts\python.exe" set "READLOOP_PYTHON=%~dp0..\readloop\backend\.venv\Scripts\python.exe"
if not exist "%READLOOP_PYTHON%" (
  echo Run backend\setup.cmd first.
  pause
  exit /b 1
)
"%READLOOP_PYTHON%" "backend\launch.py"
pause
