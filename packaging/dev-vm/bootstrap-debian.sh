#!/usr/bin/env bash
# Megamind OS Stage 3 Debian Stable Development VM Bootstrap Script
# Idempotent setup for building and testing Python, Rust, Wayland/Qt6, and live-build components.

set -euo pipefail

if [[ ! -r /etc/os-release ]]; then
    echo "ERROR: /etc/os-release not found; Debian Linux is required." >&2
    exit 1
fi

# shellcheck source=/dev/null
source /etc/os-release
if [[ "${ID:-}" != "debian" ]]; then
    echo "ERROR: Detected OS '${ID:-unknown}'. Megamind OS targets Debian Stable." >&2
    exit 1
fi

echo "==> Updating apt package index on Debian (${VERSION_CODENAME:-unknown})..."
sudo apt-get update

echo "==> Installing base build, packaging, security, Python, and Wayland packages..."
sudo apt-get install -y --no-install-recommends \
    git \
    curl \
    ca-certificates \
    build-essential \
    pkg-config \
    shellcheck \
    devscripts \
    debhelper \
    live-build \
    bubblewrap \
    nftables \
    apparmor-utils \
    sqlite3 \
    sqlcipher \
    libsqlcipher-dev \
    python3 \
    python3-venv \
    python3-pip \
    python3-pytest \
    python3-mypy \
    python3-psutil \
    python3-pyside6.qtwidgets \
    python3-pyside6.qtcore \
    python3-pyside6.qtgui \
    labwc \
    qt6-wayland \
    xwayland \
    rustc \
    cargo \
    rustfmt \
    clippy

echo "==> Installing Python developer tools (ruff) via pipx or isolated venv if missing..."
if ! command -v ruff >/dev/null 2>&1; then
    sudo apt-get install -y --no-install-recommends pipx || true
    if command -v pipx >/dev/null 2>&1; then
        pipx install ruff || true
    fi
fi

echo "==> Verifying installed toolchain versions:"
git --version
python3 --version
rustc --version
cargo --version
sqlite3 --version
bwrap --version
shellcheck --version | head -n 2

echo "==> Bootstrap complete. Next: run 'python3 -m pytest -v' and 'cargo test --workspace'."
