# ARGUS OS — Installation, WSL2 Setup & Troubleshooting Guide

## 1. Running ARGUS OS Right Now (WebView / Vite Dev Mode)

Requires **Node.js 20+** (already installed on this host):

```powershell
npm install
npm run dev
```

Then open `http://127.0.0.1:5173` in Microsoft Edge / WebView2 (or run `npm test` / `npm run build`).

---

## 2. Building the Native Windows Tauri 2 Desktop App (`.exe` / `.msi`)

Tauri 2 requires the **Rust toolchain** and **Microsoft C++ Build Tools** (MSVC linker):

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
