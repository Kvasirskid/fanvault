@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not defined JAVA_HOME set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
cd mobile
if not exist node_modules\.bin\cap.cmd call npm.cmd ci --ignore-scripts --no-fund --no-audit
if not exist node_modules\.bin\cap.cmd goto failed
call npm.cmd run sync || goto failed
cd android
call gradlew.bat --max-workers=3 :app:assembleDebug || goto failed
set "APK=app\build\outputs\apk\debug\app-debug.apk"
call "%ANDROID_HOME%\build-tools\35.0.0\apksigner.bat" verify "%APK%" || goto failed
copy /y "%APK%" "..\..\FANVAULT.apk" || goto failed
echo FANVAULT.apk este gata.
exit /b 0
:failed
echo Compilarea a esuat.
pause
exit /b 1
