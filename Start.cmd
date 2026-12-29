@echo off
cd /d "%~dp0"
node worker/start.mjs tui
pause
