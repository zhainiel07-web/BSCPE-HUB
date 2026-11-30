
@echo off
title BSCPE HUB - AI Server Restart
cd /d "%~dp0"

echo =====================================
echo       BSCPE HUB AI RESTART
echo =====================================
echo.

echo Checking port 3000...
netstat -ano | findstr ":3000" | findstr "LISTENING"

echo.
set /p PID=Enter the PID shown above (or press Enter to skip): 

if not "%PID%"=="" (
    taskkill /PID %PID% /F
)

echo.
echo Checking server code...
node --check server.mjs

if errorlevel 1 (
    echo ERROR: Server code has a syntax error.
    pause
    exit /b 1
)

echo.
echo Starting AI-enabled website...
node --env-file=auth-settings.env server.mjs

echo.
pause
