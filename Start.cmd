@echo off
setlocal
call "%~dp0WindowsBootstrap.cmd" start %1
if errorlevel 30 exit /b 30
if errorlevel 1 exit /b 1
if /i "%~1"=="--check" goto check
"%STUDIO_NODE%" "%~dp0server.mjs" --reuse-running --start-comfy
if errorlevel 3 goto failed
if not errorlevel 2 (
  if errorlevel 1 goto failed
  exit /b 0
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -File "%~dp0WindowsSetup.ps1" -Mode Guest -GuestMode Setup
if errorlevel 1 goto failed
"%STUDIO_NODE%" "%~dp0server.mjs" --open --start-comfy
if errorlevel 1 goto failed
exit /b 0

:check
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -File "%~dp0WindowsSetup.ps1" -Mode Guest -GuestMode Check
if errorlevel 1 exit /b 1
exit /b %STUDIO_FORMFRAME_STATUS%

:failed
echo [Studio] Setup or launch stopped. See the preceding error.
exit /b 1
