@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if not exist "%ADB%" set "ADB=adb.exe"
"%ADB%" -d get-state >nul 2>&1 || goto phone
if not exist "FANVAULT.apk" (
  echo Lipseste FANVAULT.apk. Ruleaza Build-APK.cmd.
  goto failed
)
echo Se instaleaza FANVAULT. Confirma instalarea pe telefon daca apare solicitarea.
"%ADB%" -d install -r "%~dp0FANVAULT.apk" || goto failed
call "%~dp0Connect-Android.cmd"
exit /b %errorlevel%
:phone
echo Telefonul nu este conectat sau nu a autorizat acest PC.
echo Deblocheaza ecranul, reconecteaza cablul si apasa Permite la depanare USB.
:failed
pause
exit /b 1
