@echo off
setlocal
cd /d "%~dp0"

echo [ARGUS OS - JEEN INDUSTRIES] Starting local backend bridge & desktop UI...
start "" /b cmd /c "npm run dev"
echo Open http://127.0.0.1:5173 in Microsoft Edge or your browser.
start "" msedge --app=http://127.0.0.1:5173
