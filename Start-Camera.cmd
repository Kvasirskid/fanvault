@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist ".venv\Scripts\python.exe" goto setup
if not exist "%USERPROFILE%\.fanvault\bridge.json" goto setup
".venv\Scripts\python.exe" hardware\bridge.py
if errorlevel 1 pause
exit /b
:setup
echo Follow hardware\README.md to install the local camera bridge.
pause
exit /b 1
