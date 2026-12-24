@echo off
cd /d "%~dp0"
if exist "%USERPROFILE%\miniconda3\python.exe" (
  "%USERPROFILE%\miniconda3\python.exe" -I serve.py
) else (
  python -I serve.py
)
if errorlevel 1 pause
