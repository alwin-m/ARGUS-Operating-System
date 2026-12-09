# Security Policy & Threat Model — VigilOS (Working Codename)

> **Status:** Stage 2 Threat Model & Security Requirements

## 1. Security Philosophy & Honest Limitations

VigilOS is engineered to minimise unintended exposure, prevent accidental unauthorised network activity, and preserve forensic integrity of investigation records. **It does not claim to make a host impervious to compromise, anonymous against nation-state traffic correlation, or safe to run untrusted malware natively.**

Known boundaries and limitations:
- **Not an anonymity/anti-forensics OS:** Unless explicitly paired with external routing (not included in Stage 1–10 core), `PASSIVE_PUBLIC` queries originate from the operator's host network and are visible to ISPs and queried services.
- **Local Root Compromise:** If an attacker gains `root` on the running OS, they can bypass user-space controls, `nftables`, and unlocked SQLCipher keys in RAM.
- **Live-Capture Privileges:** Live packet capture (`dumpcap`/`tshark`) requires `CAP_NET_RAW`/`CAP_NET_ADMIN` scoped strictly to the capture helper binary and restricted group membership.

---

## 2. Trust Boundaries

1. **TB-1: Untrusted External Data -> Parsers / Static Analyzers**
   - Threat: Malformed PCAPs, crafted PDFs/images (`exiftool`), or malicious binaries exploiting parser vulnerabilities.
   - Control: Static tools run inside `bubblewrap` (`bwrap`) with `--unshare-net` (no network exfiltration), read-only root filesystem, restricted temp directory, and AppArmor confinement.
2. **TB-2: Desktop UI / AI / Automation Scripts -> OS Execution**
   - Threat: Command injection, accidental scanning of out-of-scope targets, or privilege escalation.
   - Control: UI/Python modules never call `subprocess` with `shell=True` for external tools. Requests pass via structured JSON to the Rust **Scope Guard**, which validates arguments against tool allowlists and the Case's Authorised Scope before invoking `tool-runner`.
3. **TB-3: Local Storage -> Physical Theft / Co-located Processes**
   - Threat: Exposure of sensitive investigation notes, authorised scope lists, or collected OSINT.
   - Control: Per-case **SQLCipher** database encryption (AES-256), `0700`/`0600` file permissions, Wayland window isolation (preventing cross-window keylogging/screen scraping common in X11), and LUKS full-disk encryption at OS install time (Stage 12).
4. **TB-4: Host -> External Networks**
   - Threat: Accidental telemetry, DNS leaks during offline analysis, or unannounced connections.
   - Control: Explicit `AIRGAPPED` / `PASSIVE_ONLY` / `AUTHORISED_ACTIVE` state enforced via `nftables`, plus full disclosure of every external endpoint used by `PASSIVE_PUBLIC` modules in `docs/privacy-disclosure.md`.

---

## 3. Scope Guard Security Invariants

1. **No Raw Shell Strings:** Arguments are passed as typed `Vec<String>` and validated per tool manifest (disallowing dangerous flags like arbitrary script execution or output-overwrite outside the sandboxed run directory).
2. **Pre-Flight DNS & Private-IP Guard:** Hostname targets are resolved before execution. If a domain resolves to loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`, `fe80::/10`), or RFC1918 private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), execution is **denied** unless that exact IP/CIDR is explicitly listed in the Case's `authorised_scopes`.
3. **Time-Bounded Authorisation:** Scope entries support `expires_at_utc`; expired entries automatically fail validation.
4. **Tamper-Evident Audit:** Every `ALLOW` and `DENY` decision is written to the `audit_log` table protected by SQLite `BEFORE UPDATE` / `BEFORE DELETE` abort triggers.

---

## 4. Prohibited Features

Per project mandate, VigilOS will never include:
- Automated exploitation frameworks or payload generators
- Credential harvesting, brute-force, or password-cracking modules
- Covert persistence, C2, or security-control evasion tools
- Undisclosed telemetry, analytics, or remote crash-reporting

---

## 5. Vulnerability Disclosure (Placeholder for Stage 13 Publication)

Security issues in VigilOS (especially Scope Guard bypasses, sandbox escapes, or parser vulnerabilities) will be reported privately via GitHub Security Advisories once the public repository is initialized in Stage 3.
