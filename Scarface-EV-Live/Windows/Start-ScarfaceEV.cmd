@echo off
cd /d "%~dp0..\Mobile"
where node >nul 2>&1 || (echo Install Node.js first. & pause & exit /b 1)
start "" "http://localhost:5180"
node preview.cjs
pause
