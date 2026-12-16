@echo off
setlocal
call "%~dp0WindowsBootstrap.cmd" update %1
if errorlevel 30 exit /b 30
if errorlevel 1 exit /b 1
if /i "%~1"=="--check" (
  "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -File "%~dp0WindowsSetup.ps1" -Mode Guest -GuestMode Check
) else (
  "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -File "%~dp0WindowsSetup.ps1" -Mode Guest -GuestMode Update
)
if errorlevel 1 exit /b 1
exit /b %STUDIO_FORMFRAME_STATUS%
