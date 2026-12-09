@echo off
setlocal
cd /d "%~dp0"

if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -m desktop.shell %*
) else (
    python -m desktop.shell %*
)

if errorlevel 1 (
    echo.
    echo [Megamind OS] Exited with error code %errorlevel%.
    pause
)
