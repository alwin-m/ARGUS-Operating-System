# ARGUS OS — Architecture & Development Plan

**Product:** ARGUS Operating System (ARGUS OS)  
**Developer:** JEEN INDUSTRIES  
**Target Platforms:** Windows 10 & Windows 11  
**Linux Infrastructure:** WSL2 (Ubuntu default)

## 1. Dual-Runtime Architecture (Phase 1)

ARGUS OS separates its desktop workspace UI from native Windows & WSL2 system operations:

- **Frontend (`src/`):** React 18 + TypeScript + modern CSS (`argus.css`), providing:
  - `TopBar` (App Launcher, active window, workspaces, live clock/calendar, WSL2 indicator, Notifications, Quick Settings)
  - `Dock` (Left/Bottom configurable dock with pinned apps and live running indicators)
  - `DesktopSurface` (Built-in + custom JPG/PNG/WebP wallpapers, draggable shortcuts, context menu)
  - `WindowFrame` (Draggable, resizable, minimizable, maximizable internal windows)
  - Real apps: `TerminalApp`, `FileExplorerApp`, `LinuxManagerApp`, `BrowserApp`, `SystemMonitorApp`, `SettingsApp`
- **Native Backend (`src-tauri/`):** Tauri 2 + Rust:
  - `db.rs`: Persistent SQLite database (`rusqlite`) for preferences, shortcuts, pins, workspaces, notifications, and bookmarks
  - `wsl.rs`: Real `wsl.exe` inspection (`--status`, `--list --verbose`) with UTF-16LE decoding and non-blocking `bash -lc` execution
  - `fs_ops.rs`: Validated directory listing, creation, rename, and delete with Windows system directory protection
  - `sys_info.rs`: Real host metrics (`sysinfo`) and Mozilla Firefox detection/launch
  - `wallpaper.rs`: Safe local wallpaper validation (`.jpg`, `.jpeg`, `.png`, `.webp`)
- **Vite Dev Bridge (`vite-argus-bridge.ts`):** When running `npm run dev` prior to compiling the Tauri Rust binary, routes `/_argus_api/*` to genuine Node `os`/`fs`/`wsl.exe` calls so no output is ever simulated.

## 2. Roadmap Status

- **Phase 1 (Application Foundation):** Implemented (Desktop Shell, Personalization, SQLite/dev persistence, WSL2/Ubuntu detection, Terminal foundation, File Explorer, Integrated Browser + Firefox detection, System Monitor, About ARGUS).
- **Next Milestones:** Install `rustup` + VS Build Tools for native `tauri build` `.msi`/`.exe`, enable `wsl --install -d Ubuntu` for full APT/WSLg App Center integration.
