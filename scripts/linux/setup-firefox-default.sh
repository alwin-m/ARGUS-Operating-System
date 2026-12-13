#!/usr/bin/env bash
# ARGUS OS — Official Mozilla Firefox Installation & Default Browser Setup (Linux / WSL2)
# Handles Ubuntu Snap vs Mozilla APT repository cleanly without conflicting packages,
# installs desktop entry, and sets HTTP/HTTPS/HTML MIME associations.

set -euo pipefail

if [[ ! -r /etc/os-release ]]; then
    echo "ERROR: /etc/os-release not found." >&2
    exit 1
fi

# shellcheck source=/dev/null
source /etc/os-release
DISTRO_ID="${ID:-unknown}"
echo "[ARGUS Firefox Setup] Detected Linux distribution: ${DISTRO_ID} (${VERSION_CODENAME:-unknown})"

install_firefox_ubuntu() {
    # Check whether systemd is running (WSL2 without systemd cannot run Snap packages).
    local has_systemd="false"
    if [[ -d /run/systemd/system ]]; then
        has_systemd="true"
    fi

    if command -v firefox >/dev/null 2>&1 && ! grep -q "snap" "$(command -v firefox)" 2>/dev/null; then
        echo "[ARGUS] Native Firefox binary already present: $(command -v firefox)"
        return 0
    fi

    if [[ "${has_systemd}" == "true" ]] && command -v snap >/dev/null 2>&1; then
        if snap list firefox >/dev/null 2>&1; then
            echo "[ARGUS] Ubuntu Snap Firefox already installed."
            return 0
        fi
        echo "[ARGUS] Installing official Ubuntu Snap Firefox (systemd active)..."
        sudo snap install firefox
        return 0
    fi

    # On WSL2 without systemd (or preferring deb package without snap conflict):
    # Use Mozilla's official signed APT repository (packages.mozilla.org).
    echo "[ARGUS] Configuring official Mozilla APT repository (packages.mozilla.org)..."
    sudo apt-get update
    sudo apt-get install -y --no-install-recommends wget gpg ca-certificates xdg-utils

    sudo install -d -m 0755 /etc/apt/keyrings
    wget -q https://packages.mozilla.org/apt/repo-signing-key.gpg -O - | \
        sudo tee /etc/apt/keyrings/packages.mozilla.org.asc >/dev/null

    echo "deb [signed-by=/etc/apt/keyrings/packages.mozilla.org.asc] https://packages.mozilla.org/apt mozilla main" | \
        sudo tee /etc/apt/sources.list.d/mozilla.list >/dev/null

    # Pin Mozilla APT repository above Ubuntu's snap transitional package to avoid conflicts.
    cat <<'EOF' | sudo tee /etc/apt/preferences.d/mozilla >/dev/null
Package: *
Pin: origin packages.mozilla.org
Pin-Priority: 1000
EOF

    sudo apt-get update
    sudo apt-get install -y firefox
}

install_firefox_debian() {
    sudo apt-get update
    sudo apt-get install -y --no-install-recommends firefox-esr xdg-utils
}

case "${DISTRO_ID}" in
    ubuntu)
        install_firefox_ubuntu
        ;;
    debian)
        install_firefox_debian
        ;;
    fedora)
        sudo dnf install -y firefox xdg-utils
        ;;
    arch)
        sudo pacman -S --noconfirm --needed firefox xdg-utils
        ;;
    *)
        echo "ERROR: Unsupported distribution '${DISTRO_ID}' for automated Firefox setup." >&2
        exit 2
        ;;
esac

# Install ARGUS desktop entry for Firefox
mkdir -p "${HOME}/.local/share/applications"
cat <<'EOF' > "${HOME}/.local/share/applications/argus-firefox.desktop"
[Desktop Entry]
Version=1.0
Name=Firefox (ARGUS OS)
GenericName=Web Browser
Comment=Official ARGUS OS default web browser
Exec=firefox %u
Terminal=false
X-MultipleArgs=false
Type=Application
Icon=firefox
Categories=Network;WebBrowser;
MimeType=text/html;text/xml;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupNotify=true
EOF

if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "${HOME}/.local/share/applications" || true
fi

# Configure Firefox as default browser & MIME handler
if command -v xdg-settings >/dev/null 2>&1; then
    xdg-settings set default-web-browser argus-firefox.desktop || true
fi
if command -v xdg-mime >/dev/null 2>&1; then
    xdg-mime default argus-firefox.desktop x-scheme-handler/http || true
    xdg-mime default argus-firefox.desktop x-scheme-handler/https || true
    xdg-mime default argus-firefox.desktop text/html || true
    xdg-mime default argus-firefox.desktop application/xhtml+xml || true
fi

echo "==> Verification:"
command -v firefox
firefox --version
if command -v xdg-settings >/dev/null 2>&1; then
    echo "Default browser: $(xdg-settings get default-web-browser 2>/dev/null || echo 'unknown')"
fi
