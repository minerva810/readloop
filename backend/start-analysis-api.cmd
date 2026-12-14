@echo off
setlocal
cd /d "%~dp0"
set "READLOOP_PYTHON=%~dp0.venv\Scripts\python.exe"
if not exist "%READLOOP_PYTHON%" set "READLOOP_PYTHON=%~dp0..\..\readloop\backend\.venv\Scripts\python.exe"
"%READLOOP_PYTHON%" serve_analysis.py
pause
