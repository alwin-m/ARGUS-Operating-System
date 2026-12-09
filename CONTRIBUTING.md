# Contributing to Megamind OS

Thank you for helping build Megamind OS. Every contribution must uphold our core engineering and security standards.

## Non-Negotiable Rules

1. **No Fake UI or Stubbed Outputs:** Never add buttons, dashboard panels, or modules that display simulated data or "coming soon" placeholders.
2. **Capability Manifest Required:** Every user-facing module or external tool integration must ship a manifest matching `docs/specs/capability-manifest.schema.json` with an offline-safe `self_test`.
3. **No Shell Execution:** Never pass user/target inputs through `shell=True` or `/bin/sh -c` for tool execution. Route external tools through the Rust `scope-guard` and `tool-runner` `execve` interfaces.
4. **Defensive Scope Only:** Contributions implementing exploitation, credential theft, covert surveillance, or evasion will be rejected.
5. **Tests Required:** Every PR must pass linting, type checking, unit tests, and relevant security/integration tests.

## Development Workflow

1. Create a focused feature branch from `main`.
2. Run local checks before committing:
   - Python: `ruff check .`, `mypy`, `pytest -v`
   - Rust (inside Linux/Debian VM): `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`
   - Shell scripts: `shellcheck packaging/dev-vm/*.sh`
3. Reference the corresponding Stage or ADR (`docs/adr/`) in your commit message or PR description.
