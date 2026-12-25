@echo off
setlocal
title Anna Adarsh College for Women - College Canteen
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
if errorlevel 1 (
  echo.
  echo Failed to start Anna Adarsh College for Women - College Canteen.
  pause
  exit /b 1
)
