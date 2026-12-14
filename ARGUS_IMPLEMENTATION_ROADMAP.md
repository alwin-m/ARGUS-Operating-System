# ARGUS OS — Implementation Roadmap

**Project:** ARGUS Operating System (`ARGUS OS`)  
**Developer:** Alwin Madhu (Jeen)  
**Tagline:** *Knowledge Before Action.*

Status legend: `[DONE]` · `[IN PROGRESS]` · `[NEXT]` · `[PLANNED]` · `[BLOCKED ON HOST]`

---

## Milestone 0 — Audit & Baseline
- `[DONE]` Full repository & host environment inspection -> [ARGUS_AUDIT_REPORT.md](ARGUS_AUDIT_REPORT.md)
- `[DONE]` Baseline Vitest suite (`2/2` passing) and Vite production build (`dist-web/`)

## Milestone 1 — Core Visual Identity, Window Manager & Real Browser Fix (Sprint 1)
- `[DONE]` **Visual Identity & Branding:**
  - Deep charcoal/graphite surfaces + burgundy & wine-red default accent (`#9f1239` / `#be123c`)
  - Developer attribution (`Alwin Madhu (Jeen)`), tagline (`Knowledge Before Action.`), fixed dock/desktop icon spacing
  - *Files:* `src/styles/argus.css`, `src/app/DesktopShell.tsx`, `src/apps/SettingsApp.tsx`, `src/app/appCatalog.ts`, `src-tauri/src/db.rs`, `vite-argus-bridge.ts`
- `[DONE]` **Professional Window Management:**
  - macOS-inspired traffic lights with hover glyphs (`×`, `−`, `+`), Snap Left / Snap Right split-screen controls + drag-to-edge snapping, `Alt+Tab` application switcher, minimized window tray, workspace close
  - *Files:* `src/components/WindowFrame.tsx`, `src/components/TopBar.tsx`, `src/components/AppSwitcherModal.tsx`, `src/app/DesktopShell.tsx`
- `[DONE]` **ARGUS Browser Upgrade & Real Connectivity Probe:**
  - Working per-tab history stack (`Back`, `Forward`, `Refresh`, `Stop`), tab close, Google / DuckDuckGo / Startpage search integration, Private Browsing mode, History & Bookmarks manager
  - Backend HTTP/TLS/Header reachability probe (`probe_url`) detecting `X-Frame-Options` / `CSP frame-ancestors` honestly
  - Native Tauri `WebviewWindow` command (`open_native_webview`) + external Edge/Chrome/Firefox launcher for non-embeddable sites (Google, YouTube)
  - *Files:* `src/apps/BrowserApp.tsx`, `src/services/bridge.ts`, `vite-argus-bridge.ts`, `src-tauri/src/sys_info.rs`, `src-tauri/src/lib.rs`
- `[DONE]` **Mozilla Firefox Default System Browser Integration:**
  - Ubuntu/Linux non-conflicting installer (`scripts/linux/setup-firefox-default.sh`), XDG desktop entry (`packaging/desktop/argus-firefox.desktop`), dual Linux-WSLg / Windows-Host detection (`src-tauri/src/firefox.rs`, `vite-argus-bridge.ts`), `Default Applications` Settings tab with `profiles.ini` inspection & `xdg-settings`/`xdg-mime` integration, and URL shortcut routing (`Ctrl+Alt+B`)
  - *Doc:* [docs/argus-firefox.md](docs/argus-firefox.md) · *Tests:* `tests/argus/FirefoxIntegration.test.tsx`
- `[DONE]` **Sprint 1 Verification:**
  - Vitest tests (`5/5` passing) + `tsc --noEmit && vite build` passing (`dist-web/`)
  - *Files:* `tests/argus/DesktopShell.test.tsx`, `tests/argus/BrowserAndWindow.test.tsx`

## Milestone 2 — File Manager, Recycle Bin & Network Manager (Sprint 2)
- `[DONE]` **File Explorer Upgrades:** Rename, Copy/Cut/Paste, Move, Sort by Name/Type/Size/Modified, File Properties modal (`FileExplorerApp.tsx`, `fs_ops.rs`, `vite-argus-bridge.ts`)
- `[DONE]` **Virtual Recycle Bin:** Safe delete to ARGUS Recycle Bin (`trash_move`, `trash_list`, `trash_restore`, `trash_empty`), Restore to original path, Empty Recycle Bin confirmation
- `[DONE]` **Terminal Polish:** `ArrowUp`/`ArrowDown` command history recall, font-size controls (`A-`/`A+`), copy output, WSL distro selector (`TerminalApp.tsx`)
- `[DONE]` **Network Manager App:** Real host network adapters, live DNS lookup, and HTTPS connectivity diagnostics (`NetworkManagerApp.tsx`, `network.rs`, `vite-argus-bridge.ts`)
- `[DONE]` **Sprint 2 Verification:** `tests/argus/Sprint2Features.test.tsx` + `tsc --noEmit && vite build` passing

## Milestone 3 — Authentication, Profiles & Session Lifecycle (Sprint 3)
- `[PLANNED]` First-launch Setup Wizard (username, password, confirmation, theme, privacy defaults)
- `[PLANNED]` Argon2id credential hashing & verification (`src-tauri/src/auth.rs` using `argon2` crate)
- `[PLANNED]` Login Screen, Session Lock (`Win/Ctrl+L`), Logout, Guest Mode (ephemeral temp storage cleared on exit), Boot & Shutdown / Restart UI

## Milestone 4 — System Monitor, Security Center & Productivity Apps (Sprint 4)
- `[DONE]` **Palantir Open-Source Research & License Audit:** Evaluated 5 Palantir repos -> [ARGUS_OPEN_SOURCE_INTEGRATION_REPORT.md](ARGUS_OPEN_SOURCE_INTEGRATION_REPORT.md) & [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- `[DONE]` **System Monitor (Performance Visualization):** Live 2s host telemetry sampling + zero-dependency SVG CPU/Memory time-series charts (`PerformanceChart.tsx`, `SystemMonitorApp.tsx`)
- `[DONE]` **Security Center (Defensive Event Visibility):** Real `wevtutil` Windows Event Log querying (`System`, `Application`, `Security` with honest privilege checks) + Palantir WEF MIT taxonomy (`SecurityCenterApp.tsx`, `wefTaxonomy.ts`, `src-tauri/src/security.rs`)
- `[PLANNED]` System Monitor: Running process table, configurable resource alerts, safe process termination
- `[PLANNED]` Built-in Apps: Text Editor, Task Manager, Media Player, Application Center (Ubuntu APT search/install via WSL2 when WSL2 is enabled; `python-lsp/python-lsp-server` recommended for Python IDE)

## Milestone 5 — Native Compilation, Virtualization & Updates (Sprint 5)
- `[BLOCKED ON HOST]` Compile native Tauri 2 `.exe` / `.msi` once `rustup` + Microsoft C++ Build Tools are installed
- `[BLOCKED ON HOST]` Enable WSL2 + Ubuntu (`wsl --install -d Ubuntu`) for live Linux execution & APT testing
- `[PLANNED]` QEMU / Hyper-V VM lifecycle manager, disk snapshots & rollback, signed Update Manager
