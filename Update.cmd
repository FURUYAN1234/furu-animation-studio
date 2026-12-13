@echo off
setlocal
if /i "%~1"=="--check" (
  call "%~dp0NodeSetup.cmd" --check
) else (
  call "%~dp0NodeSetup.cmd" --update
)
if errorlevel 1 exit /b 1
echo [Studio] Checking installed components and ACE Music v1 Flash updates...
if /i "%~1"=="--check" (
  wsl.exe -d Ubuntu --cd "%~dp0." --exec bash setup.sh --check
  if errorlevel 1 exit /b 1
  exit /b 0
)
wsl.exe -d Ubuntu --cd "%~dp0." --exec bash setup.sh --update
if errorlevel 1 (echo Check WSL Ubuntu, Python and FFmpeg. & pause & exit /b 1)
echo Ready. Run Start.cmd
pause
