@echo off
cd /d "%~dp0"
netstat -ano | findstr /C:":5173 " | findstr "LISTENING" >nul
if not errorlevel 1 (
  start "" http://localhost:5173
  exit /b
)
call npm run dev -- --open --bypass-lock
pause