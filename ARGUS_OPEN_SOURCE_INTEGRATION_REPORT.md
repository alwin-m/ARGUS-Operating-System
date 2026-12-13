# ARGUS OS — Palantir Open-Source Integration Research Report

**Developer:** Alwin Madhu (Jeen)  
**Tagline:** *Knowledge Before Action.*  
**Evaluation Date:** 2026-12-14  
**ARGUS OS License:** `GPL-3.0-or-later`  
**Frontend Stack:** React 18.3 + TypeScript 5.7 + Vite 6.4 (with `@rollup/wasm-node` for Windows Smart App Control) + Tauri 2 (Rust)

---

## Executive Decision Summary

Per ARGUS OS integration rules (avoid unnecessary dependencies, preserve ARGUS visual identity, keep security boundaries intact, never adopt unmaintained/archived packages blindly):

| Repository | License | Maintenance | Decision for ARGUS OS |
| :--- | :--- | :--- | :--- |
| `palantir/blueprint` | Apache-2.0 | Active (`v6.x`) | **Selective Design Adoption / Optional Future UI Pack** (preserve custom lightweight Burgundy shell; avoid global CSS reset conflicts in core desktop) |
| `palantir/plottable` | MIT | **Archived** | **Rejected as Dependency**; replaced with zero-dependency React SVG time-series charts (`PerformanceChart.tsx`) inspired by Plottable's composition model |
| `palantir/windows-event-forwarding` | MIT | Active Reference Standard | **INTEGRATED (Priority 2)** — Adopted defensive Windows Event ID taxonomy into **ARGUS Security Center** backed by real `wevtutil` queries |
| `palantir/log4j-sniffer` | Apache-2.0 | Incident-Specific (Go) | **Deferred (Priority 5 Blueprint)** — Optional standalone CLI scanner integration in future Security Center / WSL2 App Center |
| `palantir/python-language-server` | MIT | **Archived** (Forked to `python-lsp/python-lsp-server`) | **Rejected Upstream / Recommend `pylsp` Fork** — Target active `python-lsp/python-lsp-server` inside WSL2 for future ARGUS Developer IDE |

---

## Detailed Repository Evaluations

### 1. `palantir/blueprint`
- **Repository Name:** `palantir/blueprint` (`https://github.com/palantir/blueprint`)
- **Original Author / Organization:** Palantir Technologies Inc.
- **License:** Apache License 2.0 (compatible with `GPL-3.0-or-later`; requires retaining copyright & NOTICE attribution)
- **Technical Purpose:** Enterprise React UI toolkit designed for data-dense desktop/web applications (`@blueprintjs/core`, `@blueprintjs/table`, `@blueprintjs/select`).
- **Compatibility:** Blueprint v6.x supports React 18 and React 19, TypeScript, and Vite.
- **Integration Benefits:** High-density dark-mode patterns (`bp6-dark`), accessible dialogs, keyboard hotkey patterns, and virtualized tables for dense security/process logs.
- **Potential Risks:** Blueprint injects global CSS normalization and cobalt-blue (`#2d72d2`) design tokens that clash with ARGUS OS's deep-charcoal + burgundy/wine-red (`#9f1239`) window chrome and adds >200 kB CSS/icon bundle weight.
- **Required Modifications:** Scope any future `@blueprintjs/table` usage inside isolated app views with CSS variable overrides (`--argus-accent`), never replacing `WindowFrame`, `Dock`, or `TopBar`.
- **Implementation Status:** **Evaluated — Design Patterns Adopted; Package Not Bundled Yet** (Priority 1 System Monitor & Security Center upgraded cleanly with zero CSS conflict or bundle bloat).

---

### 2. `palantir/plottable`
- **Repository Name:** `palantir/plottable` (`https://github.com/palantir/plottable`)
- **Original Author / Organization:** Palantir Technologies Inc.
- **License:** MIT License
- **Technical Purpose:** Composable TypeScript charting library built atop D3.js (axes, gridlines, line/area plots).
- **Compatibility:** **Poor.** Repository is **officially archived** by Palantir, relies on imperative DOM/D3 mutation patterns incompatible with idiomatic React 18 lifecycle and strict TypeScript 5.7 without wrappers, and pulls legacy transitive D3 dependencies.
- **Integration Benefits:** Architectural inspiration for clean axes, gridlines, and bounded time-series composition.
- **Potential Risks:** Unmaintained CVE surface in transitive dependencies, React reconciliation conflicts, and avoidable bundle weight.
- **Required Modifications:** Re-implemented the compositional SVG chart pattern natively in React (`src/components/PerformanceChart.tsx`) with zero external dependencies.
- **Implementation Status:** **Rejected Direct Package — Replaced with Native `PerformanceChart.tsx` (Priority 3 Completed).**

---

### 3. `palantir/windows-event-forwarding`
- **Repository Name:** `palantir/windows-event-forwarding` (`https://github.com/palantir/windows-event-forwarding`)
- **Original Author / Organization:** Palantir Technologies Inc.
- **License:** MIT License (requires preserving MIT copyright/permission notice in `THIRD_PARTY_NOTICES.md`)
- **Technical Purpose:** Curated defensive Windows Event Forwarding (WEF) subscription XMLs, event channel manifests, and high-signal Windows Event ID mappings (Account Management, Process Creation `4688`, Service Installation `4697`/`7045`, Log Clearing `104`/`1102`, PowerShell Script Block `4104`, Logon `4624`/`4625`).
- **Compatibility:** **Excellent.** Platform-native Windows 10/11 diagnostic standard requiring zero third-party runtime libraries.
- **Integration Benefits:** Gives **ARGUS Security Center** real defensive classification of live Windows Event Logs (`System`, `Application`, and `Security` when elevated) rather than raw opaque IDs.
- **Potential Risks:** Standard non-admin Windows users receive `Access is denied` when querying the `Security` channel directly (`SeSecurityPrivilege`). Must **never** silently elevate privileges or fabricate events.
- **Required Modifications:** Created a least-privilege event reader (`wevtutil qe <channel> /c:N /rd:true /f:xml` in Rust `src-tauri/src/security.rs` and `vite-argus-bridge.ts`) paired with `src/app/wefTaxonomy.ts` + `src/apps/SecurityCenterApp.tsx` that clearly displays `Access Denied (Elevation Required)` for restricted channels while surfacing live accessible `System` and `Application` events.
- **Implementation Status:** **INTEGRATED (Priority 2 Completed).**

---

### 4. `palantir/log4j-sniffer`
- **Repository Name:** `palantir/log4j-sniffer` (`https://github.com/palantir/log4j-sniffer`)
- **Original Author / Organization:** Palantir Technologies Inc.
- **License:** Apache License 2.0
- **Technical Purpose:** Go CLI scanner inspecting filesystems and nested JAR/WAR/EAR/ZIP archives for vulnerable Log4j versions (Log4Shell CVEs).
- **Compatibility:** Standalone Go binary; requires Go toolchain to compile or external binary distribution; targets Java Log4j specifically rather than general OS/Python/Node/Rust vulnerabilities.
- **Integration Benefits:** Useful reference for safe non-executing archive inspection inside a sandboxed directory.
- **Potential Risks:** Shipping an unrequested Go binary increases installer size and maintenance burden for a single historical vulnerability family.
- **Required Modifications:** If added later (Milestone 4/5), invoke only as an optional user-installed CLI inside WSL2 or signed external tool wrapper alongside broader scanners (`trivy` / `osv-scanner`).
- **Implementation Status:** **Evaluated — Deferred as Optional Future Scanner Plugin.**

---

### 5. `palantir/python-language-server`
- **Repository Name:** `palantir/python-language-server` (`https://github.com/palantir/python-language-server`)
- **Original Author / Organization:** Palantir Technologies Inc.
- **License:** MIT License
- **Technical Purpose:** Python Language Server Protocol (LSP) server (`pyls`) enabling autocomplete, diagnostics, and hover info in code editors.
- **Compatibility:** **Archived / Unmaintained Upstream.** Community and Spyder maintainers forked it into the actively maintained **`python-lsp/python-lsp-server`** (`pylsp`, MIT License).
- **Integration Benefits:** Ideal backend for a future **ARGUS Code Editor** application running Python analysis safely inside WSL2 Ubuntu.
- **Potential Risks:** Depending on the dead `palantir/python-language-server` package fails on modern Python 3.12+ ASTs.
- **Required Modifications:** Target **`python-lsp/python-lsp-server` (`pylsp`)** inside WSL2 Ubuntu when building the future Developer Workspace (Milestone 4/5).
- **Implementation Status:** **Evaluated — Rejected Archived Upstream; Active Fork `python-lsp-server` Recommended for Future Developer IDE.**
