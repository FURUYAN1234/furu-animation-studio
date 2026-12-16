@echo off
setlocal
call "%~dp0WindowsBootstrap.cmd" update %1
if errorlevel 30 exit /b 30
if errorlevel 1 exit /b 1
if /i "%~1"=="--check" (
  "%STUDIO_NODE%" "%~dp0windows-runtime.mjs" guest check
) else (
  "%STUDIO_NODE%" "%~dp0windows-runtime.mjs" guest update
)
if errorlevel 1 exit /b 1
exit /b %STUDIO_FORMFRAME_STATUS%
