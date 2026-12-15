@echo off
setlocal
cd /d "%~dp0"

echo ========================================================
echo   ARGUS OS Installer - Alwin Madhu (Jeen)
echo   Knowledge Before Action.
echo ========================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0packaging\windows\Install-ARGUS-OS.ps1" -LaunchAfterInstall
if errorlevel 1 (
    echo.
    echo [ERROR] Installation failed. Review the message above.
    pause
    exit /b 1
)

echo.
echo [DONE] ARGUS OS is installed in your Start Menu and Desktop.
timeout /t 3 >nul
