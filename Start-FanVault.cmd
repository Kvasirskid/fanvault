@echo off
setlocal
cd /d "%~dp0" || goto failed
node check-fanvault.js
if "%errorlevel%"=="10" goto launch
if errorlevel 1 goto failed
if /i not "%~1"=="--no-open" start "" "http://localhost:5173/"
exit /b 0

:launch
rem Keep Base44's per-session upload folder outside the shared Windows Temp folder.
set "FV_TEMP=%LOCALAPPDATA%\FanVault\DevTemp"
if not exist "%FV_TEMP%\" mkdir "%FV_TEMP%"
if not exist "%FV_TEMP%\" (
  echo Cannot create the local FanVault upload directory.
  goto failed
)
set "TEMP=%FV_TEMP%"
set "TMP=%FV_TEMP%"
echo Starting FanVault. Keep this window open and visit http://localhost:5173/ when ready.
call npx.cmd --yes base44@0.3.10 dev --port 4400
if errorlevel 1 goto failed
exit /b 0

:failed
echo FanVault could not start. See the message above.
pause
exit /b 1
