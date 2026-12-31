@echo off
setlocal
if /i "%~1"=="--install-ffmpeg-skill" goto skill
call "%~dp0WindowsBootstrap.cmd" start %1
if errorlevel 30 exit /b 30
if errorlevel 1 exit /b 1
if /i "%~1"=="--check" goto check
"%STUDIO_NODE%" "%~dp0windows-runtime.mjs" server reuse-running
if errorlevel 3 goto failed
if not errorlevel 2 (
  if errorlevel 1 goto failed
  exit /b 0
)
"%STUDIO_NODE%" "%~dp0windows-runtime.mjs" guest setup
if errorlevel 1 goto failed
"%STUDIO_NODE%" "%~dp0windows-runtime.mjs" server open
if errorlevel 1 goto failed
exit /b 0

:skill
call "%~dp0NodeSetup.cmd"
if errorlevel 1 exit /b 1
"%STUDIO_NODE%" "%~dp0ffmpeg-skill.mjs" install
exit /b %errorlevel%

:check
"%STUDIO_NODE%" "%~dp0windows-runtime.mjs" guest check
if errorlevel 1 exit /b 1
exit /b %STUDIO_FORMFRAME_STATUS%

:failed
echo [Studio] Setup or launch stopped. See the preceding error.
exit /b 1
