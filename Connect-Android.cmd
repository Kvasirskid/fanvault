@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if not exist "%ADB%" set "ADB=adb.exe"
"%ADB%" -d get-state >nul 2>&1 || goto phone
node check-fanvault.js
if "%errorlevel%"=="10" goto launch
if errorlevel 1 goto failed
goto connect
:launch
start "FANVAULT server" "%ComSpec%" /d /c call "%~dp0Start-FanVault.cmd" --no-open
echo Pornire server FANVAULT...
node check-fanvault.js --wait && goto connect
echo Verifica fereastra serverului.
goto failed
:connect
"%ADB%" -d reverse tcp:5173 tcp:5173 || goto failed
"%ADB%" -d reverse tcp:4400 tcp:4400 || goto failed
"%ADB%" -d shell pm path ro.fanvault.mobile | findstr /b "package:" >nul
if errorlevel 1 goto browser
"%ADB%" -d shell am start -W -n ro.fanvault.mobile/.MainActivity || goto failed
echo Daca apare ecranul de conectare, apasa Reincearca.
exit /b 0
:browser
"%ADB%" -d shell am start -W -a android.intent.action.VIEW -d http://127.0.0.1:5173/ -p com.android.chrome || goto failed
exit /b 0
:phone
echo Conecteaza telefonul prin USB, deblocheaza-l si accepta depanarea USB.
:failed
pause
exit /b 1
