@echo off
chcp 65001 >nul
cd /d "%~dp0server"
if not exist node_modules (
  echo Устанавливаю зависимости...
  call npm install
)
start "" http://localhost:3000/
node server.js
pause
