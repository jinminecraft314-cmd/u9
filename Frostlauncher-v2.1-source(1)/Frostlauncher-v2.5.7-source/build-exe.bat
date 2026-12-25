@echo off
cd /d "%~dp0"
echo ================================================
echo   Frost Launcher v2.1 - Windows (.exe) Builder
echo ================================================
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Node.js LTS not found. Install from https://nodejs.org/
  pause
  exit /b 1
)
echo [1/3] Installing dependencies...
call npm install
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] npm install failed.
  pause
  exit /b 1
)
echo [2/3] Building UI and Windows .exe...
call npm run build:exe
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Build failed.
  pause
  exit /b 1
)
echo [3/3] Done! Opening release folder...
if exist "%~dp0release" explorer "%~dp0release"
pause