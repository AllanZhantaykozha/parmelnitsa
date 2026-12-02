@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist server\node_modules call npm --prefix server install
if not exist client\node_modules call npm --prefix client install
if not exist client\dist\index.html call npm run build
start "" http://localhost:3000/
node server\server.js
pause
