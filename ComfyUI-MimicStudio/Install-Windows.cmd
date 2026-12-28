@echo off
setlocal
cd /d "%~dp0"
set "PY=..\..\..\python_embeded\python.exe"
if not exist "%PY%" (
 echo Please run this script inside ComfyUI_windows_portable\ComfyUI\custom_nodes\ComfyUI-MimicStudio
 echo For a venv, run python -m pip install --target deps -r requirements.txt
 pause
 exit /b 1
)
"%PY%" -s -m pip install --upgrade --target deps -r requirements.txt
if errorlevel 1 (
 echo Install failed. Check Python and network.
 pause
 exit /b 1
)
"%PY%" -s check.py
pause
