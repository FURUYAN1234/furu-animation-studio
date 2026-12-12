@echo off
setlocal
where node >nul 2>&1 || (echo Please install Node.js 22 or newer. & pause & exit /b 1)
node "%~dp0server.mjs" --open
pause
