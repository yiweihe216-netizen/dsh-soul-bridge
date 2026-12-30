@echo off
cd /d "%~dp0"
chcp 65001 >nul
node clip-demo.mjs
pause
