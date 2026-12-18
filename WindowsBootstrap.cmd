@echo off
rem Called by Start, Setup and Update. Pass the selected distro back to the caller.
setlocal DisableDelayedExpansion
set "phase=%~1"
set "checks=%~2"
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if /i "%checks%"=="--check" (
  call "%~dp0NodeSetup.cmd" --check
) else (
  if /i "%phase%"=="update" (
    call "%~dp0NodeSetup.cmd" --update
  ) else (
    call "%~dp0NodeSetup.cmd"
  )
)
if errorlevel 1 exit /b 1
if /i "%checks%"=="--check" (
  "%STUDIO_NODE%" "%~dp0windows-runtime.mjs" inspect
  if errorlevel 1 exit /b 1
) else (
  "%STUDIO_NODE%" "%~dp0windows-runtime.mjs" ready
  if errorlevel 3 exit /b 1
  if errorlevel 2 (
    "%PS%" -NoProfile -File "%~dp0WindowsSetup.ps1" -Mode Prepare
    if errorlevel 30 exit /b 30
    if errorlevel 1 exit /b 1
  ) else if errorlevel 1 exit /b 1
)
"%STUDIO_NODE%" "%~dp0windows-runtime.mjs" select >nul
if errorlevel 2 (
  echo [Studio] No compatible Ubuntu WSL 2 distribution was selected.
  exit /b 1
)
if errorlevel 1 exit /b 1
set "formframe=0"
if /i "%checks%"=="--check" (
  "%STUDIO_NODE%" "%~dp0formframe-setup.mjs" --check
) else if /i "%phase%"=="update" (
  "%STUDIO_NODE%" "%~dp0formframe-setup.mjs" --update
) else (
  "%STUDIO_NODE%" "%~dp0formframe-setup.mjs" --ensure
)
if errorlevel 1 set "formframe=2"
if "%formframe%"=="2" echo [Studio] FormFrame is pending. Existing editing features are available.
endlocal & set "STUDIO_NODE=%STUDIO_NODE%" & set "STUDIO_FORMFRAME_STATUS=%formframe%"
exit /b 0
