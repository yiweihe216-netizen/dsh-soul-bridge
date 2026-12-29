@echo off
cd /d "%~dp0"
where dsh >nul 2>nul || (echo DSH not found & pause & exit /b 1)
call dsh plugin --profile tui add "%~dp0dsh-soul-bridge-7.2.0.tgz"
pause
