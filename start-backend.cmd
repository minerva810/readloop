@echo off
cd /d "%~dp0"
if not exist "backend\.venv\Scripts\python.exe" (
  echo Run backend\setup.cmd first.
  pause
  exit /b 1
)
"backend\.venv\Scripts\python.exe" "backend\launch.py"
pause
