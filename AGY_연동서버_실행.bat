@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [5-2 과학 평가] AGY (Antigravity CLI) 로컬 연동 서버를 시작합니다...
node scripts\agy-bridge.mjs
pause
