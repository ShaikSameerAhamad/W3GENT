@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or newer is required. Install it from https://nodejs.org/
  pause
  exit /b 1
)
if not exist "site-a\runtime\index.js" (
  echo First-time Cognizant runtime setup - requires Git and internet.
  call npm run setup:official
  if errorlevel 1 (echo Official setup failed; read README.md & pause & exit /b 1)
)
echo Starting VoltParts and Mendwell...
start "W3GENT provider servers" cmd /k npm run dev
timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:4101"
start "" "http://localhost:4102"
echo Websites opened. Keep the server terminal running.
pause
