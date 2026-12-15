param(
    [switch]$SkipBuild,
    [switch]$NoDesktopShortcut,
    [switch]$LaunchAfterInstall
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\ARGUS OS"
$StartMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$DesktopDir = [Environment]::GetFolderPath("Desktop")

Write-Host "==> Installing ARGUS OS (Alwin Madhu / Jeen)..." -ForegroundColor Cyan

if (-not $SkipBuild -or -not (Test-Path (Join-Path $RepoRoot "dist-web\index.html"))) {
    Write-Host "==> Building production web bundle (dist-web)..."
    Push-Location $RepoRoot
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) {
            throw "npm run build failed with exit code $LASTEXITCODE"
        }
    } finally {
        Pop-Location
    }
}

$NodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $NodeCmd) {
    throw "Node.js (node.exe) is required on PATH to install ARGUS OS."
}

New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
foreach ($sub in @("dist-web", "server", "packaging\windows")) {
    $src = Join-Path $RepoRoot $sub
    $dst = Join-Path $InstallDir $sub
    if (Test-Path $dst) {
        Remove-Item -Recurse -Force $dst
    }
    New-Item -ItemType Directory -Path (Split-Path $dst -Parent) -Force | Out-Null
    Copy-Item -Path $src -Destination $dst -Recurse -Force
}

$IconSrc = Join-Path $RepoRoot "src-tauri\icons\icon.ico"
$IconDst = Join-Path $InstallDir "argus.ico"
if (Test-Path $IconSrc) {
    Copy-Item -Path $IconSrc -Destination $IconDst -Force
}

Set-Content -Path (Join-Path $InstallDir "node-path.txt") -Value $NodeCmd.Source -Encoding ASCII

$VbsTarget = Join-Path $InstallDir "packaging\windows\argus-launcher.vbs"
$WScriptExe = Join-Path $env:SystemRoot "System32\wscript.exe"
$Wsh = New-Object -ComObject WScript.Shell

$CreateShortcut = {
    param([string]$LnkPath)
    $sc = $Wsh.CreateShortcut($LnkPath)
    $sc.TargetPath = $WScriptExe
    $sc.Arguments = "`"$VbsTarget`""
    $sc.WorkingDirectory = $InstallDir
    $sc.Description = "ARGUS Operating System — Knowledge Before Action."
    if (Test-Path $IconDst) {
        $sc.IconLocation = "$IconDst,0"
    }
    $sc.Save()
}

New-Item -ItemType Directory -Path $StartMenuDir -Force | Out-Null
& $CreateShortcut (Join-Path $StartMenuDir "ARGUS OS.lnk")

if (-not $NoDesktopShortcut -and (Test-Path $DesktopDir)) {
    & $CreateShortcut (Join-Path $DesktopDir "ARGUS OS.lnk")
}

# Register in Windows Settings -> Apps -> Installed apps
$UninstallScript = Join-Path $InstallDir "packaging\windows\Uninstall-ARGUS-OS.ps1"
$RegPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ARGUSOS"
New-Item -Path $RegPath -Force | Out-Null
Set-ItemProperty -Path $RegPath -Name "DisplayName" -Value "ARGUS OS"
Set-ItemProperty -Path $RegPath -Name "DisplayVersion" -Value "0.1.0"
Set-ItemProperty -Path $RegPath -Name "Publisher" -Value "Alwin Madhu (Jeen)"
Set-ItemProperty -Path $RegPath -Name "InstallLocation" -Value $InstallDir
if (Test-Path $IconDst) {
    Set-ItemProperty -Path $RegPath -Name "DisplayIcon" -Value $IconDst
}
Set-ItemProperty -Path $RegPath -Name "UninstallString" -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$UninstallScript`""
Set-ItemProperty -Path $RegPath -Name "NoModify" -Value 1 -Type DWord
Set-ItemProperty -Path $RegPath -Name "NoRepair" -Value 1 -Type DWord

Write-Host "==> ARGUS OS installed successfully!" -ForegroundColor Green
Write-Host "    Install Path : $InstallDir"
Write-Host "    Start Menu   : $(Join-Path $StartMenuDir 'ARGUS OS.lnk')"
if (-not $NoDesktopShortcut) {
    Write-Host "    Desktop Icon : $(Join-Path $DesktopDir 'ARGUS OS.lnk')"
}

if ($LaunchAfterInstall) {
    Start-Process -FilePath $WScriptExe -ArgumentList "`"$VbsTarget`""
}
