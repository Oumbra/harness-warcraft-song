@echo off
rem Lance l installateur (Windows). Les options sont transmises : install.cmd --aide
where node >nul 2>nul || (echo Node.js 18 ou plus recent est requis : https://nodejs.org & pause & exit /b 1)
node "%~dp0install.mjs" %*
if "%~1"=="" pause
