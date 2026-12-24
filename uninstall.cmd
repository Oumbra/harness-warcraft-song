@echo off
rem Lance la desinstallation (Windows). Les options sont transmises : uninstall.cmd --aide
where node >nul 2>nul || (echo Node.js 18 ou plus recent est requis : https://nodejs.org & pause & exit /b 1)
node "%~dp0uninstall.mjs" %*
if "%~1"=="" pause
