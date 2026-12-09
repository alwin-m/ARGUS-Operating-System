# Megamind OS Development Guide

This guide explains how to prepare the **Debian Stable** development environment (recommended inside a VM when developing on Windows) and verify the repository locally.

---

## 1. Host & VM Architecture (Windows Host -> Debian Stable VM)

While Stage 2–3 schema and Python unit tests run directly on Windows (`Python 3.11+`), sandboxing (`bubblewrap`), Wayland (`labwc`), `sqlcipher`, `nftables`, `.deb` packaging, and `live-build` require **Debian Stable**.

### Recommended VM Specs
- **OS:** Debian 12 (Bookworm) or Debian 13 (Trixie) Stable (`amd64` netinst)
- **vCPUs:** 4+ cores
- **RAM:** 8 GB (on a 16+ GB host)
- **Disk:** 60–80 GB dynamically allocated NVMe/VirtIO disk
- **Hypervisor:** VirtualBox, VMware Workstation, Hyper-V, or QEMU/KVM

---

## 2. Provisioning the Debian Stable Dev VM

Inside your fresh Debian Stable VM, clone or mount the repository and run the idempotent bootstrap script:

```bash
chmod +x packaging/dev-vm/bootstrap-debian.sh
./packaging/dev-vm/bootstrap-debian.sh
```

This installs:
- **System & Packaging:** `git`, `build-essential`, `pkg-config`, `shellcheck`, `devscripts`, `debhelper`, `live-build`
- **Security & Isolation:** `bubblewrap`, `nftables`, `apparmor-utils`, `sqlite3`, `sqlcipher`, `libsqlcipher-dev`
- **Python Stack:** `python3`, `python3-venv`, `python3-pip`, `python3-pytest`, `python3-mypy`, `python3-pyside6.qtwidgets` (or venv tooling), `ruff` (checked/installed via pipx/venv where needed)
- **Desktop / Wayland:** `labwc`, `qt6-wayland`, `xwayland`
- **Rust Toolchain:** `rustc`, `cargo`, `clippy`, `rustfmt`

---

## 3. Running Tests

### On Windows Host (Python Specs & Core Tests)
```powershell
python -m pytest -v
```

### On Debian Stable VM (Full Suite: Python + Rust + ShellCheck)
```bash
python3 -m pytest -v
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
shellcheck packaging/dev-vm/*.sh
```
