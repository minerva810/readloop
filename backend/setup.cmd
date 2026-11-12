@echo off
cd /d "%~dp0"
echo Python 3.11 or later is required.
py -3 -m venv .venv
if errorlevel 1 goto error
".venv\Scripts\python.exe" -m pip install -r requirements-embedding.txt -r analysis-source/readloop-analysis_api/ai/api/requirements.txt
if errorlevel 1 goto error
echo Setup complete. OpenAI calls remain disabled by default.
pause
exit /b 0
:error
echo Setup failed. Read the error above.
pause
exit /b 1
