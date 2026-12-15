param(
    [switch]$PurgeData
)

$ErrorActionPreference = "Stop"

$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\ARGUS OS"
$DataDir = Join-Path $env:LOCALAPPDATA "ARGUS OS"
$StartMenuLnk = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\ARGUS OS.lnk"
$DesktopLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "ARGUS OS.lnk"
$RegPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ARGUSOS"

foreach ($lnk in @($StartMenuLnk, $DesktopLnk)) {
    if (Test-Path $lnk) {
        Remove-Item -Force $lnk
    }
}

if (Test-Path $InstallDir) {
    Remove-Item -Recurse -Force $InstallDir
}

if (Test-Path $RegPath) {
    Remove-Item -Recurse -Force $RegPath
}

if ($PurgeData -and (Test-Path $DataDir)) {
    Remove-Item -Recurse -Force $DataDir
}

Write-Host "ARGUS OS uninstalled."
