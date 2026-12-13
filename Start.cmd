@echo off
setlocal
node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)" >nul 2>&1 || (echo Node.js 22+ required. & pause & exit /b 1)
echo [Studio] Checking local requirements...
if /i "%~1"=="--check" (
  wsl.exe -d Ubuntu --cd "%~dp0." --exec bash setup.sh --check
  if errorlevel 1 exit /b 1
  exit /b 0
)
wsl.exe -d Ubuntu --cd "%~dp0." --exec bash setup.sh
if errorlevel 1 (echo Setup failed. Check WSL and the message above. & pause & exit /b 1)
node "%~dp0server.mjs" --open
pause
