@echo off
cd /d "%~dp0"
set NODE_ENV=production
title TOMY Schedule Checker
echo.
echo   Starting server on http://localhost:3000
echo.
start /b cmd /c "ping -n 4 127.0.0.1 >nul && start http://localhost:3000"
node.exe --max-old-space-size=2048 start.js
echo.
echo   Server stopped.
pause
