# ARGUS OS — Installation, WSL2 Setup & Troubleshooting Guide

## 1. Install ARGUS OS as a Windows App (Recommended — No Terminal Needed)

Double-click **`Install-ARGUS-OS.bat`** in the project root (or run in PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File .\packaging\windows\Install-ARGUS-OS.ps1 -LaunchAfterInstall
```

This installs ARGUS OS into `%LOCALAPPDATA%\Programs\ARGUS OS\`, adds **ARGUS OS** to your **Windows Start Menu** and **Desktop** with the ARGUS icon, and registers an uninstaller in **Windows Settings -> Apps -> Installed apps**. Once installed, open **ARGUS OS** directly from your Start Menu or Desktop anytime—no `npm run dev` needed.

To uninstall later, use **Windows Settings -> Installed apps -> ARGUS OS -> Uninstall** (or run `packaging\windows\Uninstall-ARGUS-OS.ps1`).

---

## 2. Running in Developer Mode (Vite Hot Reload)

Requires **Node.js 20+**:

```powershell
npm install
npm run dev
```

Then open `http://127.0.0.1:5173` in Microsoft Edge (or run `npm test` / `npm run build`).

---

## 3. Building the Native Windows Tauri 2 Installer (`.msi` / `.exe`)

- **Option A (GitHub Actions — Zero Local C++ Install):** Run the **`ARGUS OS Windows Installer (Tauri 2)`** workflow (`.github/workflows/release.yml`) in GitHub Actions to generate downloadable `.msi` and `-setup.exe` installers.
- **Option B (Local Compilation):** Tauri 2 requires **Rust** and **Microsoft C++ Build Tools** (MSVC linker):

1. Install **Microsoft Visual Studio 2022 Build Tools** (select *Desktop development with C++*):
   ```powershell
   winget install Microsoft.VisualStudio.2022.BuildTools
   ```
2. Install **Rust (`rustup`)**:
   ```powershell
   winget install Rustlang.Rustup
   ```
3. Open a fresh PowerShell terminal and verify:
   ```powershell
   rustc --version
   cargo --version
   ```
4. Launch or build the native Windows Tauri 2 app:
   ```powershell
   npm run tauri dev
   npm run tauri build
   ```

---

## 3. Enabling Genuine Linux Support (WSL2 + Ubuntu)

ARGUS OS detects `wsl.exe` automatically without blocking desktop startup. If **WSL2 Setup Needed** appears:

1. Open **PowerShell as Administrator**.
2. Run:
   ```powershell
   wsl --install -d Ubuntu
   ```
3. Reboot Windows when prompted.
4. Complete the Ubuntu username/password setup in the Ubuntu console window.
5. Open **Linux Environment** inside ARGUS OS and click **Retry Detection**.

---

## 4. Installing Mozilla Firefox (Optional External Browser)

```powershell
winget install Mozilla.Firefox
```
Once installed, **ARGUS Browser -> Open in Firefox** detects and launches Firefox directly.
