@echo off
setlocal
call :locate
if errorlevel 1 goto need
"%nodeExe%" --version
if /i not "%~1"=="--update" goto done
where winget >nul 2>&1 || goto done
choice /C YN /N /M "Check and update Windows Node.js LTS via winget? [Y/N] "
if errorlevel 2 goto done
if not errorlevel 1 exit /b 1
winget upgrade --id OpenJS.NodeJS.LTS --exact --source winget
if errorlevel 1 echo [Studio] Keeping the installed Node.js release.
goto verify

:need
echo [Studio] Node.js 22 or later is required.
if /i "%~1"=="--check" exit /b 1
where winget >nul 2>&1 || (
  echo [Studio] Windows Package Manager is unavailable. Install the official Node.js LTS and launch again.
  exit /b 1
)
choice /C YN /N /M "Install Node.js LTS from OpenJS via winget? [Y/N] "
if errorlevel 2 exit /b 1
if not errorlevel 1 exit /b 1
winget install --id OpenJS.NodeJS.LTS --exact --source winget
if errorlevel 1 exit /b 1

:verify
call :locate
if errorlevel 1 exit /b 1

:done
endlocal & set "STUDIO_NODE=%nodeExe%"
exit /b 0

:locate
set "nodeExe="
for /f "delims=" %%N in ('where.exe node.exe 2^>nul') do if not defined nodeExe call :probe "%%N"
if not defined nodeExe call :probe "%ProgramFiles%\nodejs\node.exe"
if not defined nodeExe call :probe "%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined nodeExe exit /b 1
exit /b 0

:probe
if not exist "%~1" exit /b 1
"%~1" -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)" >nul 2>&1
if errorlevel 1 exit /b 1
set "nodeExe=%~1"
exit /b 0
