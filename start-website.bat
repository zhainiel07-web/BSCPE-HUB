
@echo off
setlocal EnableExtensions
cd /d "%~dp0"

title BSCPE Hub
set "BSCPE_ROOT=%~dp0"

REM =====================================
REM CHECK REQUIRED FILES
REM =====================================

where node >nul 2>&1
if errorlevel 1 goto NO_NODE

if not exist "server.mjs" goto MISSING
if not exist "login.html" goto MISSING
if not exist "bscpe-local.js" goto MISSING
if not exist "auth-settings.env" goto MISSING
if not exist "video\banner.mp4" goto MISSING

REM =====================================
REM CHECK EXISTING SERVER
REM =====================================

:CHECK_SERVER

node --env-file=auth-settings.env -e "(async()=>{let r;try{r=await fetch('http://127.0.0.1:3000/auth/config',{signal:AbortSignal.timeout(2500)})}catch{const s=require('node:net').connect({host:'127.0.0.1',port:3000});s.on('connect',()=>{s.destroy();process.exit(3)});s.on('error',e=>{s.destroy();process.exit(e.code==='ECONNREFUSED'?1:3)});s.setTimeout(2500,()=>{s.destroy();process.exit(3)});return}try{if(!r.ok)process.exit(3);const c=await r.json();if(c.url!==new URL(process.env.SUPABASE_URL).origin||c.publishableKey!==process.env.SUPABASE_PUBLISHABLE_KEY)process.exit(3);const v=await fetch('http://127.0.0.1:3000/video/banner.mp4',{method:'HEAD',signal:AbortSignal.timeout(3000)});process.exit(v.ok&&(v.headers.get('content-type')||'').includes('video/mp4')?0:2)}catch{process.exit(2)}})()"

set "STATE=%errorlevel%"

if "%STATE%"=="0" goto OPEN_WEBSITE
if "%STATE%"=="1" goto START_SERVER
if "%STATE%"=="2" goto RESTART_SERVER

goto PORT_ERROR

REM =====================================
REM RESTART OUTDATED BSCPE SERVER
REM =====================================

:RESTART_SERVER

REM Only stop a Node server.mjs process after
REM its auth configuration matched this project.

powershell -NoProfile -Command "$c=Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if(!$c){exit 0}; $p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$c.OwningProcess); if(!$p -or $p.Name -ine 'node.exe' -or $p.CommandLine -notmatch 'server\.mjs'){exit 1}; Stop-Process -Id $c.OwningProcess -Force -ErrorAction Stop; Start-Sleep -Seconds 2; exit 0"

if errorlevel 1 goto PORT_ERROR

REM =====================================
REM START SERVER SILENTLY
REM =====================================

:START_SERVER

powershell -NoProfile -Command "$r=$env:BSCPE_ROOT; Start-Process -FilePath 'node.exe' -ArgumentList @('--env-file=auth-settings.env','server.mjs') -WorkingDirectory $r -WindowStyle Hidden -RedirectStandardOutput (Join-Path $r 'bscpe-server.log') -RedirectStandardError (Join-Path $r 'bscpe-server-errors.log')"

if errorlevel 1 goto START_ERROR

REM =====================================
REM WAIT FOR SERVER AND CHECK BANNER
REM =====================================

node --env-file=auth-settings.env -e "(async()=>{for(let i=0;i<50;i++){try{const r=await fetch('http://127.0.0.1:3000/auth/config',{signal:AbortSignal.timeout(1000)});if(!r.ok)throw Error('not ready');const c=await r.json();if(c.url!==new URL(process.env.SUPABASE_URL).origin||c.publishableKey!==process.env.SUPABASE_PUBLISHABLE_KEY)process.exit(3);const v=await fetch('http://127.0.0.1:3000/video/banner.mp4',{method:'HEAD',signal:AbortSignal.timeout(2000)});if(v.ok&&(v.headers.get('content-type')||'').includes('video/mp4'))process.exit(0);if(v.status===404)process.exit(4)}catch{}await new Promise(r=>setTimeout(r,300))}process.exit(5)})()"

if errorlevel 1 goto START_ERROR

REM =====================================
REM OPEN WEBSITE
REM =====================================

:OPEN_WEBSITE

start "" "http://localhost:3000/login.html"

REM Close launcher automatically.
exit /b 0

REM =====================================
REM ERROR MESSAGES
REM =====================================

:NO_NODE
echo.
echo ERROR: Node.js is not installed.
echo Install Node.js first.
goto FAILED

:MISSING
echo.
echo ERROR: A required website file is missing.
echo.
echo Make sure these files exist:
echo server.mjs
echo login.html
echo bscpe-local.js
echo auth-settings.env
echo video\banner.mp4
echo.
echo Folder: %~dp0
goto FAILED

:PORT_ERROR
echo.
echo ERROR: Port 3000 is being used by
echo a process that cannot safely be restarted.
echo.
echo Close the other server manually.
goto FAILED

:START_ERROR
echo.
echo ERROR: BSCPE Hub could not start correctly.
echo.
echo Check the server log files:
echo bscpe-server.log
echo bscpe-server-errors.log
echo.
echo Confirm that your updated server.mjs
echo is serving video\banner.mp4.
goto FAILED

:FAILED
echo.
pause
exit /b 1
