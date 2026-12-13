@echo off
setlocal
if /i "%~1"=="--check" (
  call "%~dp0NodeSetup.cmd" --check
) else (
  call "%~dp0NodeSetup.cmd"
)
if errorlevel 1 exit /b 1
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
