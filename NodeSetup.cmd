@echo off
setlocal
node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)" >nul 2>&1
if errorlevel 1 goto need
node -v
if /i not "%~1"=="--update" exit /b 0
where winget >nul 2>&1 || (echo To update Node.js use https://nodejs.org/ & exit /b 0)
choice /C YN /N /M "Check and update Windows Node.js LTS via winget? [Y/N] "
if errorlevel 2 exit /b 0
if not errorlevel 1 exit /b 1
winget upgrade --id OpenJS.NodeJS.LTS --exact --source winget
if errorlevel 1 echo No update applied. Check the winget message above. Continuing with the installed version.
goto verify
:need
echo Node.js version 22 or newer is required. See https://nodejs.org/
if /i "%~1"=="--check" exit /b 1
where winget >nul 2>&1 || exit /b 1
choice /C YN /N /M "Install Node.js LTS on Windows via winget? [Y/N] "
if errorlevel 2 exit /b 1
if not errorlevel 1 exit /b 1
winget install --id OpenJS.NodeJS.LTS --exact --source winget
if errorlevel 1 exit /b 1
:verify
node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)" >nul 2>&1 || (echo Reopen the launcher to refresh PATH. & exit /b 1)
exit /b 0
