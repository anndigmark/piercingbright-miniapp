@echo off
setlocal
title Bright mini app
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
    echo.
    echo [!] Python not found.
    echo     Install it from python.org and tick "Add python.exe to PATH".
    echo.
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo [1/2] Creating virtual environment, this takes about a minute...
    python -m venv .venv
    if errorlevel 1 goto :err
)

echo [2/2] Installing dependencies...
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto :err

echo.
echo ================================================
echo   Open in your browser:  http://localhost:8000
echo   To stop:               press Ctrl+C
echo   Keep this window open while you use the app.
echo ================================================
echo.

cd app
"..\.venv\Scripts\python.exe" -m uvicorn main:app --port 8000
echo.
echo Server stopped.
pause
exit /b 0

:err
echo.
echo [!] Something went wrong. Copy the text above and send it.
echo.
pause
exit /b 1
