# ADR-0001: Base Operating System and Core Technology Stack

- **Status:** Accepted (Stage 2)
- **Date:** 2026-12-01

## Context

The project requires a reliable, privacy-respecting Linux environment for OSINT, CTI, network visibility, digital investigation, and defensive tool orchestration, built package-first and assembled later into an installable ISO.

## Decisions

1. **Base OS: Debian Stable** (with selective `debian-backports` for hardware/kernel support as needed).
   - *Why:* Native `live-build` toolchain, zero commercial telemetry/Snap overhead, predictable ABI for `.deb` packages, strong security-team patching, and alignment with reproducible builds.
   - *Rejected:* Linux From Scratch (unsustainable maintenance), Arch Linux (rolling ABI breaks ISO/package stability), Ubuntu LTS (Snap daemon & telemetry friction), Fedora (shorter lifecycle & heavier `livemedia-creator` workflow).
2. **Security-Critical Core: Rust (`scope-guard`, `tool-runner`)**
   - *Why:* Memory safety, strict type-checked policy enforcement, static binary deployment, zero shell-script ambiguity.
3. **Intelligence & Orchestration Layer: Python 3.11+ (typed with `mypy` + `pydantic`)**
   - *Why:* Rich OSINT/CTI library ecosystem and rapid parser development.
4. **Desktop Stack: Wayland (`labwc` compositor) + Qt 6 (`PySide6`)**
   - *Why:* Wayland enforces inter-window input/screen isolation that X11 lacks; `labwc` avoids writing a compositor from scratch; Qt 6 provides mature multi-pane analytical widgets and integrated terminal hosting.
5. **Local Storage: SQLite + SQLCipher**
   - *Why:* Self-contained per-case encrypted vault files with ACID guarantees and zero background DB server exposure.
6. **Build & Admin Glue: Bash (strict `set -euo pipefail` + `shellcheck`)**
   - *Why:* Standard for Debian packaging and `live-build` hooks; prohibited for application or policy logic.

## Consequences

- Development on Windows hosts must use a Debian Stable VM (or WSL2 for unit logic + Debian VM for `bwrap`/Wayland/`live-build`).
- Python dependencies must be packaged cleanly to respect Debian PEP 668 (preferring `python3-*` Debian packages or isolated `.deb` virtualenvs under `/opt/`).
