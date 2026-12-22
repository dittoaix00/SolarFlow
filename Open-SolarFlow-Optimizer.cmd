@echo off
setlocal
cd /d "%~dp0studio"
set "TEMP=%CD%\data"
set "TMP=%TEMP%"
set "PYTHONUTF8=1"
if not exist "data" mkdir "data"
powershell.exe -NoProfile -Command "try { $null=Invoke-RestMethod 'http://127.0.0.1:8768/config' -TimeoutSec 2; exit 0 } catch { exit 1 }"
if errorlevel 1 start "SolarFlow Optimizer 8768" /min ".venv\Scripts\python.exe" -B opt_server.py
powershell.exe -NoProfile -Command "foreach ($i in 1..30) { try { $null=Invoke-RestMethod 'http://127.0.0.1:8768/config' -TimeoutSec 2; Start-Process 'http://127.0.0.1:8768/'; exit 0 } catch { Start-Sleep -Milliseconds 500 } }; exit 1"
if errorlevel 1 pause

