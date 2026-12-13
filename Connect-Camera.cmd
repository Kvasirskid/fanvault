@echo off
setlocal
cd /d "%~dp0" || exit /b 1
".venv\Scripts\python.exe" hardware\bridge.py --configure-camera
if errorlevel 1 pause
