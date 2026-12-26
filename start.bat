@echo off
title Bangla Video Studio
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version, then open this again.
  start "" https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules\remotion (
  echo First run: installing. This takes a few minutes and needs internet...
  call npm ci
  if errorlevel 1 (
    echo Install failed. Check your internet and try again.
    pause
    exit /b 1
  )
)
node server\index.js
if errorlevel 1 pause
