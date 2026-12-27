@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo 请先安装 Node.js 22 或更新版本。
 pause
 exit /b 1
)
if not exist .env (
 copy .env.example .env >nul
 echo 已创建 .env，请填写 API_KEY 后重新启动。
 notepad .env
 exit /b 0
)
node --env-file-if-exists=.env server.js
pause
