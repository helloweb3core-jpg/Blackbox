@echo off
title Blackbox internet server
cd /d "%~dp0server"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
echo Installing Cloudflare tools...
call npm install
if errorlevel 1 goto fail
echo A browser window opens. Log in to Cloudflare and press Allow.
call npx wrangler login
if errorlevel 1 goto fail
call npx wrangler deploy
if errorlevel 1 goto fail
echo.
echo Done. Open the address that ends in workers.dev in a browser to use Blackbox there.
echo In the Windows app, paste it in: menu, Preferences, Internet server for live boards.
pause
exit /b 0
:fail
echo.
echo Something went wrong. Scroll up to see the error.
pause
exit /b 1
