@echo off
setlocal
cd /d "%~dp0"

echo [ARGUS OS - JEEN INDUSTRIES] Starting local backend bridge & desktop UI...
start "" /b cmd /c "npm run dev"

set "BROWSER_EXE="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    set "BROWSER_EXE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
) else if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    set "BROWSER_EXE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) else if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    set "BROWSER_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
)

if defined BROWSER_EXE (
    start "" "%BROWSER_EXE%" --app=http://127.0.0.1:5173
) else (
    start "" http://127.0.0.1:5173
)
