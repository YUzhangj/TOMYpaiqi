@echo off
taskkill /f /im node.exe 2>nul
echo 服务已停止
timeout /t 2 /nobreak >nul
