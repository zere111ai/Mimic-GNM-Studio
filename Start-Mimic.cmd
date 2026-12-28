@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (python -I -S "%~dp0start_mimic.py") else (py -3 -I -S "%~dp0start_mimic.py")
if errorlevel 1 pause
