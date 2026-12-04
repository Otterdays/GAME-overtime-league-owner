@echo off
rem OVERTIME - League Owner launcher
rem Double-click to start the game server. Optional first argument: port (default 5173).
rem Any process already listening on the chosen port is stopped first.

cd /d "%~dp0"

set PORT=%1
if "%PORT%"=="" set PORT=5173

echo Stopping anything already listening on port %PORT% ...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort %PORT% -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"

echo Starting OVERTIME at http://localhost:%PORT% ...
node serve.mjs %PORT%
if errorlevel 1 (
    echo.
    echo Server failed to start. If the port is already in use, close the other server or pick another port, e.g. launch.bat 5174
)
pause
