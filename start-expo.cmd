@echo off
cd /d "%~dp0"
node.exe -e "const p=require('./node_modules/expo/package.json'); require('@expo/ngrok'); if(!p.version.startsWith('58.')) process.exit(1)" >nul 2>&1
if errorlevel 1 (
  call npm.cmd ci
  if errorlevel 1 goto error
)
echo Starting ReadLoop for remote Expo Go access. Keep this window open.
call npm.cmd start
if errorlevel 1 goto error
pause
exit /b 0
:error
echo Installation or startup failed. Read the error above.
pause
exit /b 1
