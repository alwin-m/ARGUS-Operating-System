# Megamind OS

> **Motto:** *Knowledge Before Action*  
> **Project:** Megamind Operating System (`MegamindOS`)  
> **License:** GNU General Public License v3.0 or later (`GPL-3.0-or-later`)

Megamind OS is an open-source, Linux-based cyber intelligence and defensive security operating environment built on **Debian Stable** for legitimate cybersecurity research: OSINT, Cyber Threat Intelligence (CTI), network visibility, digital investigation, and defensive analysis.

---

## Core Engineering Rules

1. **No Fake UI / Zero Mock Output:** Every UI control is backed by a live capability registered in the **Capability Registry**. Features appear active only when their dependency checks and non-destructive `self_test` pass.
2. **Scope Guard (Fail-Closed):** Any `ACTIVE_TARGET` operation requires an unlocked investigation Case with a matching, unexpired **Authorised Scope** entry and `AUTHORISED_ACTIVE` network mode. Passive public lookups require no target scope, and local static analyzers run offline inside `bubblewrap` (`--unshare-net`).
3. **Evidence Integrity:** Every tool run is invoked via structured `execve` `argv` arrays (no shells), logged with UTC timestamps, hashed with SHA-256, and stored in per-case encrypted **SQLCipher** vaults.
4. **Defensive & Legal Boundaries:** Megamind OS excludes exploitation payloads, credential harvesting, covert persistence, or security-control evasion.

---

## Project Status

- **Stage 1:** Technical Feasibility Study — Complete
- **Stage 2:** System Architecture, Threat Model, Capability/Scope JSON Schemas, Evidence DDL — Complete ([ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md))
- **Stage 3:** Repository Initialization, Workspace Skeletons, CI, and Debian VM Bootstrap — **In Progress**

---

## Repository Layout

- `core/` — Core platform components (`scope-guard`, `tool-runner`, `capability-registry`, `evidence-vault`)
- `intelligence/` — OSINT, CTI, Network Intelligence, and Reporting modules
- `desktop/` — Wayland (`labwc`) + Qt 6 (`PySide6`) desktop shell & workspace
- `tools/` — Declarative capability manifests and curated Debian tool manager
- `os-config/` — AppArmor profiles, `nftables` egress rules, Wayland, and sysctl configs
- `packaging/` — Dev VM bootstrap, `.deb` packaging, and `live-build` ISO configs
- `docs/` — Architecture Decision Records (`docs/adr/`), JSON schemas (`docs/specs/`), and guides
- `tests/` — Unit, security, integration, and VM smoke tests

---

## Quick Verification (Current Stage)

```bash
python -m pytest -v
```

See [docs/development-guide.md](docs/development-guide.md) to set up the Debian Stable development VM and Rust/Python toolchains.
