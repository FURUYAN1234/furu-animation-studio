@echo off
setlocal
where node >nul 2>&1 || (echo Node.js 22+ required. & pause & exit /b 1)
wsl.exe -d Ubuntu --cd "%~dp0." --exec bash setup.sh
if errorlevel 1 (echo Check WSL Ubuntu, Python and FFmpeg. & pause & exit /b 1)
echo Ready. Run Start.cmd
pause
