# ARGUS OS — Phase Zero Project Audit Report

**Project:** ARGUS Operating System (`ARGUS OS`)  
**Developer:** Alwin Madhu (Jeen)  
**Tagline:** *Knowledge Before Action.*  
**Repository:** https://github.com/alwin-m/ARGUS-Operating-System-ARGUS-OS-  
**Audit Date:** 2026-12-14

---

## 1. Existing Architecture & Observed Host Environment

### Active Stack
- **Frontend:** React 18.3, TypeScript 5.7, Vite 6.4 (with `@rollup/wasm-node` override for Windows Smart App Control compatibility), `lucide-react`, custom CSS (`src/styles/argus.css`).
- **Desktop / Native Backend:** Tauri 2 (`src-tauri/`) with Rust modules (`db.rs`, `wsl.rs`, `fs_ops.rs`, `sys_info.rs`, `wallpaper.rs`, `lib.rs`, `main.rs`) using `rusqlite` (bundled SQLite) and `sysinfo`.
- **Local Dev IPC Bridge:** `vite-argus-bridge.ts` provides `/_argus_api/*` backed by real Node `os`, `fs`, and `wsl.exe` calls when running under `npm run dev` prior to compiling the Tauri Rust binary.
- **Legacy Files in Repo:** Earlier Python 3.12 / PySide6 prototype (`core/`, `desktop/`, `tests/unit/`, `pyproject.toml`, `Cargo.toml`) remains preserved in repo from Stages 2–4 prior to the Tauri 2 + React pivot.

### Host Environment Check (Observed)
| Component | Status | Notes |
| :--- | :--- | :--- |
| Node.js / npm | **Installed** | `v20.18.0` / `10.8.2` |
| WebView2 Runtime | **Installed** | `158.0.4370.61` |
| Windows Smart App Control | **Active** | Blocks unsigned native `.node` (`rollup.win32-x64-msvc.node`) and `mypy.exe`/`.pyd`; resolved via `@rollup/wasm-node` |
| Rust (`rustc` / `cargo`) & MSVC Build Tools | **Missing** | `src-tauri/` Rust code is written but cannot compile locally until `rustup` + VS Build Tools are installed |
| WSL2 / Ubuntu | **Not Installed** | `wsl.exe` exists; `wsl --status` reports WSL is not installed (`wsl --install -d Ubuntu` required as Admin) |
| Mozilla Firefox | **Not Installed** | Not found in `Program Files` or `LOCALAPPDATA` |
| Microsoft Edge / Chrome | **Installed** | Found at standard `Program Files (x86)` / `Program Files` paths |

---

## 2. Feature & Subsystem Implementation Inventory

Classification Rubric:
`1` FULLY IMPLEMENTED AND WORKING · `2` IMPLEMENTED BUT NEEDS IMPROVEMENT · `3` PARTIALLY IMPLEMENTED · `4` UI ONLY — NO REAL FUNCTIONALITY · `5` BROKEN · `6` NOT IMPLEMENTED

| Subsystem / Feature | Status | Evidence & Exact Findings |
| :--- | :--- | :--- |
| **Desktop Shell (`DesktopShell.tsx`, `TopBar.tsx`, `Dock.tsx`)** | `2` Needs Improvement | Top bar, clock/calendar, workspace creation/switching, dock indicators, quick settings, notifications, and `Ctrl+Space` launcher work. Missing `Alt+Tab` switcher, minimized window selector, workspace rename/close, and burgundy/wine-red identity + `Alwin Madhu (Jeen)` branding. |
| **Desktop Surface & Shortcuts (`DesktopSurface.tsx`)** | `2` Needs Improvement | Wallpapers, draggable icons, double-click launch, and right-click context menu work. Default icon `x: 24` sits tight against the dock on narrow screens; shortcut rename UI missing. |
| **Personalization & Persistence (`SettingsApp.tsx`, `db.rs`)** | `1` Fully Working | Built-in gradients + custom JPG/PNG/WebP upload, 5 wallpaper modes (`fill`/`fit`/`stretch`/`center`/`tile`), Dark/Light themes, accent color, dock position, clock 12/24h, and SQLite/JSON persistence all work and pass tests. |
| **Window Management (`WindowFrame.tsx`)** | `2` Needs Improvement | Drag, resize, focus stacking, close/minimize/maximize, double-click maximize work. Missing snap-left/snap-right split-screen, `Alt+Tab` multitasking switcher, and smooth transitions. |
| **ARGUS Browser (`BrowserApp.tsx`)** | `5` **BROKEN / Critical** | **Bug 1:** Back & Forward buttons both call `navigate(activeTab.url)` with zero history stack (`Back`/`Forward` do not work). **Bug 2:** No tab close button, no stop-loading, no history viewer, no download manager, no private mode, no search-engine selector (hardcoded to DuckDuckGo). **Bug 3:** Uses `<iframe>` only, which fails silently on sites with `X-Frame-Options` / `CSP frame-ancestors` (Google, YouTube, GitHub) without explaining why or offering a real native/external fallback. |
| **WSL2 & Ubuntu Manager (`LinuxManagerApp.tsx`, `wsl.rs`)** | `1` Fully Working | Real `wsl.exe --status` and `--list --verbose` UTF-16LE decoding; honestly detects missing WSL2 and displays Admin setup steps + Retry Detection. |
| **Linux Terminal (`TerminalApp.tsx`, `wsl.rs`)** | `2` Needs Improvement | Runs real non-simulated `wsl.exe -d <distro> -- bash -lc` commands across tabs and blocks simulation when WSL2 is absent. Missing arrow-key history recall, copy/paste polish, font size setting, and streaming PTY for interactive TUI tools (`top`, `htop`, `vim`). |
| **File Explorer (`FileExplorerApp.tsx`, `fs_ops.rs`)** | `2` Needs Improvement | Real directory browsing, quick places, folder creation, delete confirmation, list/grid views, protected Windows directory guard. Missing rename UI, copy/cut/paste/move, file properties dialog, sorting columns, and Recycle Bin. |
| **System Monitor (`SystemMonitorApp.tsx`, `sys_info.rs`)** | `3` Partially Implemented | Displays real hostname, OS, CPU cores/load, RAM, and WSL2 state. Missing live auto-refresh, disk/storage metrics, running process table, resource threshold alerts, and safe process termination. |
| **Internet Connectivity & Network Manager** | `6` Not Implemented | QuickSettings only reads `navigator.onLine`. No backend DNS/HTTPS reachability probe, adapter/firewall/proxy/DNS UI, or traffic monitor. |
| **User Registration, Login & Argon2id Auth** | `6` Not Implemented | No first-launch setup wizard, Argon2id password hashing, login gate, session lock, or Guest Mode. |
| **Recycle Bin & Storage Management** | `6` Not Implemented | Deletions are permanent (`fs::remove_dir_all`/`remove_file`). No virtual Recycle Bin or restore workflow. |
| **Security Center & Permission Manager** | `6` Not Implemented | No permission matrix, audit event viewer, or hardware access gatekeeper UI yet. |
| **Application Ecosystem (Text Editor, Media Player, Task Manager, App Center/APT)** | `6` Not Implemented | `app-center` ID exists in types/Rust seed list (`db.rs`) but has no UI view or APT integration yet. |
| **Virtualization (QEMU/KVM/Hyper-V VM & Snapshots)** | `6` Not Implemented | Architecture only covers WSL2 + host IPC at Phase 1; full hypervisor VM lifecycle is planned for later phases. |
| **Software Update System** | `6` Not Implemented | No update check, signature verification, or rollback UI. |

---

## 3. Security & Performance Assessment

### Security Findings
1. **Positive:** No hardcoded simulated terminal or fake WSL status; Windows system directories (`C:\Windows`, `Program Files`, `ProgramData`) are blocked from deletion/modification in both Rust (`fs_ops.rs`) and Vite bridge (`vite-argus-bridge.ts`).
2. **Risk — Shell Injection Surface in `wsl.rs` / `vite-argus-bridge.ts`:** `bash -lc <command>` intentionally runs user terminal input, which is correct for an interactive shell, **provided** untrusted web content (`BrowserApp`) can never invoke `runWslCommand`. Tauri capabilities (`capabilities/default.json`) and iframe `sandbox` enforce this boundary, and CSP in `tauri.conf.json` must remain strict.
3. **Risk — `BrowserApp` Iframe Sandbox:** Currently uses `allow-scripts allow-same-origin` without clear restriction notice or external protocol guard; needs explicit HTTP/HTTPS URL validation, search-engine URL sanitization, and per-website permission/private-mode controls.
4. **Gap — Auth & Storage Encryption:** No Argon2id login or encrypted virtual vault is active yet in ARGUS OS.

### Performance Findings
1. Vite production bundle is lean (`dist-web/assets/index-*.js` ~213 kB raw / 64 kB gzip).
2. `DesktopShell` polls nothing unnecessarily on idle, though `SystemMonitorApp` needs a controlled interval only while open (avoiding background polling when closed).
3. Windows Smart App Control requires `@rollup/wasm-node` in `package.json` `overrides` so local builds and Vitest stay fast and functional.

---

## 4. Recommended Upgrade Order (Starting Immediately)

1. **Git Checkpoint** before major upgrades.
2. **Sprint 1 (Current Turn — Core Foundation & Broken Subsystems):**
   - **Branding & Visual Identity Upgrade:** `ARGUS OS` by `Alwin Madhu (Jeen)` — *Knowledge Before Action.*, deep charcoal/graphite + **burgundy / wine-red** palette (`#9f1239` / `#be123c`), refined desktop icon layout.
   - **Professional Window Management:** macOS-inspired traffic-light controls with hover glyphs, **Snap Left / Snap Right** split-screen, **`Alt+Tab` App Switcher**, workspace rename/close, and minimized window restore menu.
   - **NEXUS/ARGUS Browser Fix & Real Connectivity:** Real per-tab navigation history (`Back`, `Forward`, `Refresh`, `Stop`), closeable tabs, search-engine selector (**Google**, DuckDuckGo, Startpage), Private Browsing toggle, History & Bookmarks management, Downloads log, real backend **URL/DNS/HTTPS Reachability & Frame-Restriction Probe** (`probe_url`), plus native **Tauri `WebviewWindow`** / **External Browser (Edge/Firefox)** launch when a site like Google or YouTube blocks `<iframe>` embedding in preview mode.
   - **Tests & Docs Update:** Comprehensive Vitest coverage for all upgraded modules.
3. **Sprint 2:** File Manager Upgrade (Rename, Copy/Move, Properties, Sorting, Virtual Recycle Bin & Restore) + Terminal History/Font/Copy-Paste Polish + Real Host Connectivity/Network Manager.
4. **Sprint 3:** First-Launch Setup Wizard, Login Screen & Argon2id Auth (in Rust) + Guest Mode + Session Locking + Lock/Power Menu.
5. **Sprint 4:** System Monitor Upgrade (auto-refresh, real process list, disk/network stats) + Security Center + Text Editor + Task Manager + Application Center (Ubuntu APT via WSL2).
6. **Sprint 5:** Native Tauri 2 compilation (`rustup` + VS Build Tools), QEMU/Hyper-V VM lifecycle & snapshots, signed Update Manager.
