@echo off
setlocal DisableDelayedExpansion
if /i "%~1"=="--fx" goto fx
if /i "%~1"=="--fx-all" goto fx
echo VFX pack: Update.cmd --fx  /  Optional engines: Update.cmd --fx-all
set "three_mode="
set "three_flag="
if /i "%~1"=="--3d-only" set "three_mode=3d-update"
if /i "%~1"=="--3d-check" set "three_mode=3d-check"
if /i "%~1"=="--3d-repair" set "three_mode=3d-repair"
if defined three_mode goto three
if /i "%~1"=="--with-3d" set "three_flag=--with-3d"
echo Optional 3D tools: %~nx0 --3d-only or %~nx0 --with-3d
call "%~dp0WindowsBootstrap.cmd" update %1
if errorlevel 30 exit /b 30
if errorlevel 1 exit /b 1
if /i "%~1"=="--check" (
  "%STUDIO_NODE%" "%~dp0windows-runtime.mjs" guest check
) else (
  "%STUDIO_NODE%" "%~dp0windows-runtime.mjs" guest update %three_flag%
)
if errorlevel 1 exit /b 1
exit /b %STUDIO_FORMFRAME_STATUS%

:three
call "%~dp0NodeSetup.cmd" --check
if errorlevel 1 exit /b 1
"%STUDIO_NODE%" "%~dp0windows-runtime.mjs" guest %three_mode%
exit /b %errorlevel%

:fx
call "%~dp0NodeSetup.cmd" --check
if errorlevel 1 exit /b 1
"%STUDIO_NODE%" "%~dp0fx-runtime.mjs" install
if errorlevel 1 exit /b 1
if /i "%~1"=="--fx-all" "%STUDIO_NODE%" "%~dp0fx-install.mjs"
exit /b %errorlevel%
