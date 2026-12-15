# ARGUS Operating System (ARGUS OS)

> **Knowledge Before Action.**  
> **Developed by Alwin Madhu (Jeen)**  
> **Repository:** https://github.com/alwin-m/ARGUS-Operating-System-ARGUS-OS-

ARGUS OS is a Linux-powered Windows 10/11 desktop computing environment built with **Tauri 2**, **React**, **TypeScript**, **Rust**, **SQLite**, and **WSL2 (Ubuntu)**.

---

## Phase 1 Implemented Features

- **ARGUS Desktop Workspace:** Translucent TopBar (workspaces, live clock/calendar, WSL2 indicator, notifications, quick settings), customizable Left/Bottom Dock, cosmic/graphite/aurora wallpapers, custom wallpaper upload, draggable desktop shortcuts, context menu, and draggable/resizable internal windows.
- **Universal Launcher (`Ctrl+Space`):** Instant search across ARGUS applications and shortcuts.
- **WSL2 & Ubuntu Linux Environment Manager:** Real `wsl.exe` inspection with honest status reporting and guided Administrator setup when WSL2 is missing.
- **Linux Terminal:** Multi-tab Bash execution routed directly through `wsl.exe` (never simulated).
- **File Explorer:** Real Windows and `\\wsl.localhost` filesystem browsing, folder creation, deletion confirmation, and list/grid views.
- **ARGUS Browser + Firefox Integration:** Tabbed integrated browsing, bookmarks, and real Mozilla Firefox detection/launch.
- **System Monitor & Settings:** Live host metrics, `ARGUS Dark` / `ARGUS Light` themes, accent colors, dock/icon settings, and **About ARGUS OS**.

---

## Install & Open Like a Windows App

Double-click **`Install-ARGUS-OS.bat`** (or run `.\packaging\windows\Install-ARGUS-OS.ps1 -LaunchAfterInstall`) to install **ARGUS OS** into your **Windows Start Menu** and **Desktop**—open it anytime with one click without running `npm run dev`.

For developers (`npm test`, `npm run build`, `npm run dev`) or building the native Tauri 2 `.msi`/`.exe` installer (`.github/workflows/release.yml`), see [docs/argus-installation.md](docs/argus-installation.md).
