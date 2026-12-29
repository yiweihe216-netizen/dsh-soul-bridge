@echo off
cd /d "%~dp0"
node tests/personaeval.js demo holdout
pause
