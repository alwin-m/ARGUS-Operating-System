# ARGUS OS — Official Mozilla Firefox Default Browser Guide

**Developer:** Alwin Madhu (Jeen)  
**Tagline:** *Knowledge Before Action.*

---

## 1. Architecture: Linux Guest Firefox vs. Windows Host Firefox vs. WebView

ARGUS OS **never confuses** the Linux guest browser with the Windows host browser, and **never pretends** a separate Firefox process is embedded inside a web `<iframe>`:

1. **Preferred — Linux Guest Firefox (WSL2 Ubuntu + WSLg):**
   - Installed natively inside the WSL2 Linux environment using [scripts/linux/setup-firefox-default.sh](../scripts/linux/setup-firefox-default.sh).
   - Launches via `wsl.exe -d <distro> -- firefox` directly into the WSLg desktop window, preserving Linux profiles (`~/.mozilla/firefox/profiles.ini`) and Linux sandbox boundaries.
2. **Optional — Windows Host Firefox:**
   - Independently detected at standard Windows install paths (`Program Files\Mozilla Firefox\firefox.exe`, etc.) and launched when explicitly selected or configured.
3. **Fallback — ARGUS Integrated WebView:**
   - Used for quick inline docs/navigation or when neither WSL2 Linux Firefox nor Windows Firefox is installed yet.

---

## 2. Ubuntu Non-Conflicting Installation & Default MIME Associations

Modern Ubuntu uses a Snap transitional `firefox` package that fails inside WSL2 environments without `systemd`. To avoid Snap/APT conflicts, [setup-firefox-default.sh](../scripts/linux/setup-firefox-default.sh):
1. Detects `/etc/os-release` (`ubuntu`, `debian`, `fedora`, `arch`).
2. On **Ubuntu**: uses `snap install firefox` **only** if `/run/systemd/system` is active; otherwise configures **Mozilla's official signed APT repository** (`packages.mozilla.org`) with `Pin-Priority: 1000` so Ubuntu's transitional Snap package does not conflict.
3. Installs [argus-firefox.desktop](../packaging/desktop/argus-firefox.desktop) into `~/.local/share/applications/`.
4. Registers `http`, `https`, `text/html`, and `application/xhtml+xml` via `xdg-settings` and `xdg-mime`.

---

## 3. Current Host Verification Status (2026-12-14)

- **Automated Unit/UI Verification (Passing):** Script safety, desktop entry MIME associations, Default Applications UI, profile parsing, and URL routing are verified via Vitest (`tests/argus/FirefoxIntegration.test.tsx`).
- **Live Runtime Note on This Host:** Because WSL2 (`wsl --install -d Ubuntu`) and Windows Firefox (`winget install Mozilla.Firefox`) are **not yet installed** on this specific Windows host, live Google/YouTube/profile persistence checks inside a running Firefox binary must be executed after enabling WSL2 + Ubuntu (or installing Windows Firefox).
