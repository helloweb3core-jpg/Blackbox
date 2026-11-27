@echo off
title Blackbox build
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
echo Installing packages...
call npm install
if errorlevel 1 goto fail
echo Preparing viewer libraries...
call npm run vendor
if errorlevel 1 goto fail
echo Building the installer and the portable exe...
call npm run dist
if errorlevel 1 goto fail
echo.
echo Done. Open the "release" folder:
echo   Blackbox Setup 2.2.0.exe   (installer)
echo   Blackbox-portable-2.2.0.exe (no install needed)
start "" "%~dp0release"
pause
exit /b 0
:fail
echo.
echo Build failed. Scroll up to see the error.
pause
exit /b 1
