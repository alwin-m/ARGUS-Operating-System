# System Architecture — VigilOS (Working Codename)

> **Status:** Stage 2 Specification (Drafted for review before Stage 3 repository initialization)  
> **Working Codename:** `VigilOS` (final brand name to be locked prior to Stage 3 public repository creation)  
> **Motto:** *Knowledge Before Action*

---

## 1. Architectural Principles & Non-Negotiable Invariants

1. **Zero-Mock / Real-Capability Mandate:** No UI view, action button, or module card may appear enabled unless its backing component passes a live dependency and self-test check via the **Capability Registry**.
2. **Fail-Closed Scope Enforcement:** Any operation classified as `ACTIVE_TARGET` must pass through the **Scope Guard** before process creation. Unknown, expired, or unparseable targets are denied by default.
3. **No-Shell Execution:** Integrated tools are invoked strictly via structured `execve` argument arrays (`argv`), never via `/bin/sh -c` or string interpolation.
4. **Tamper-Evident Evidence Chain:** Every tool execution, passive lookup, and imported artifact is recorded in the active case's encrypted **SQLCipher** database with UTC timestamp, exact command/parameters, and SHA-256 digests.
5. **Transparent Egress:** The system maintains an explicit global Network Mode (`AIRGAPPED`, `PASSIVE_ONLY`, `AUTHORISED_ACTIVE`) enforced at both the application control plane and host `nftables` layer.

---

## 2. Layered System Architecture

```text
+-----------------------------------------------------------------------+
| Layer 4: Desktop & Intelligence UI (Wayland [labwc] + Qt 6 / PySide6) |
|  - Intelligence Dashboard   - OSINT / CTI / NetIntel Workspaces       |
|  - Capability Inspector     - Case & Evidence Manager                 |
|  - Integrated Terminal      - Report Builder (Markdown / PDF)         |
+-----------------------------------+-----------------------------------+
                                    | Local JSON-RPC / CLI IPC (strict schemas)
+-----------------------------------v-----------------------------------+
| Layer 3: Control Plane & Intelligence Engine                          |
|  - Capability Registry (Python): manifest loader + live self-tests    |
|  - Intelligence Modules (Python): OSINT, CTI, NetIntel, Reporting     |
|  - Evidence Vault (Python + SQLCipher): cases, hashes, entities       |
+-----------------------------------+-----------------------------------+
                                    | Structured ToolRequest JSON
+-----------------------------------v-----------------------------------+
| Layer 2: Security Enforcement Boundary (Rust)                         |
|  - Scope Guard: target extraction, DNS pinning, scope match, audit    |
|  - Tool Runner: bubblewrap (bwrap) sandbox, stdout/stderr/hash capture|
+-----------------------------------+-----------------------------------+
                                    | Constrained execve() inside sandbox
+-----------------------------------v-----------------------------------+
| Layer 1: Hardened Linux Base (Debian Stable)                          |
|  - Curated Debian tools (dig, whois, tshark, nmap, yara, exiftool...) |
|  - AppArmor profiles  - nftables egress rules  - systemd hardening    |
+-----------------------------------------------------------------------+
```

---

## 3. Core Subsystem Specifications

### 3.1 Capability Registry (`core/capability-registry`)
- **Role:** Single source of truth for what features exist, what they require, and whether they actually work on the current machine.
- **Manifest Location:** `tools/manifests/*.json` conforming to `docs/specs/capability-manifest.schema.json`.
- **States:**
  - `AVAILABLE`: All declared binary, Python package, filesystem, and privilege dependencies are present and `self_test` exited `0` within timeout.
  - `DEGRADED`: Core binary works, but optional enrichment/database (e.g., local offline MITRE ATT&CK bundle) is missing; UI shows degraded reason and disables only the affected sub-action.
  - `UNAVAILABLE`: Required dependency missing or `self_test` failed; UI displays the exact missing dependency, exit output, and suggested `apt` / configuration fix.
- **Self-Test Rules:** Self-tests must be non-destructive, deterministic, and offline-safe (e.g., `yara --version`, compiling a 1-line dummy YARA rule in memory, checking `SQLCipher` read/write). Network-dependent checks must not cause a module to fail offline; network availability is tracked separately by the **Network State Monitor**.

### 3.2 Scope Guard (`core/scope-guard`, Rust)
- **Role:** Policy Enforcement Point (PEP) between the Control Plane and OS execution.
- **Tool Network Classifications:**
  - `PASSIVE_LOCAL`: Operates strictly on local files/evidence (e.g., `yara`, `exiftool`, offline `tshark -r`, `strings`). Requires no target scope; permitted in `AIRGAPPED` mode.
  - `PASSIVE_PUBLIC`: Queries public third-party infrastructure/registries (e.g., `dig`, `whois`, RDAP, Certificate Transparency, public CTI feeds). Requires no per-target authorisation, **blocked in `AIRGAPPED` mode**, and logged with disclosed destination endpoint.
  - `ACTIVE_TARGET`: Actively sends probes/connections to a specific target host or network (e.g., `nmap`, active HTTP header/TLS probing, live interface capture filters). **Requires:**
    1. Global Network Mode == `AUTHORISED_ACTIVE`.
    2. An active, unlocked Case in the Evidence Vault.
    3. Every extracted target (IP, CIDR, domain, URL host) matches an unexpired, enabled entry in that Case's `authorised_scopes` table.
    4. For hostnames/domains: Scope Guard resolves DNS immediately prior to execution and verifies **every resolved IP** is either explicitly in an allowed IP/CIDR range or matches an explicit domain-scope rule where dynamic IP resolution is permitted (preventing SSRF / internal RFC1918 pivoting unless RFC1918 is explicitly authorised).
- **Deny-by-Default Guarantee:** If target extraction is ambiguous, any argument flag attempts shell/script execution (e.g., `nmap --script` with arbitrary paths), or a scope rule is expired, Scope Guard rejects the request and writes a `SCOPE_DENIED` entry to `audit_log`.

### 3.3 Sandboxed Tool Runner (`core/tool-runner`, Rust)
- Receives a Scope-Guard-approved `ExecutionTicket` (short-lived signed/verified request struct).
- Displays the exact `argv` vector to the UI before/during execution.
- Launches the target binary inside `bubblewrap` (`bwrap`) with:
  - Read-only root/usr mounts (`--ro-bind`), isolated `/tmp`, dedicated per-run output directory, `--unshare-pid`, `--unshare-ipc`, `--die-with-parent`, and `--new-session`.
  - `--unshare-net` automatically enforced for `PASSIVE_LOCAL` tools so a "local-only" analyzer cannot leak data over the network.
- Streams stdout/stderr to the UI, enforces wall-clock timeout, computes SHA-256 of command output and generated artifacts, and commits a `tool_runs` + `evidence_items` record to the Evidence Vault.

### 3.4 Evidence Management System (`core/evidence-vault`)
- One **SQLCipher** (AES-256-CBC + HMAC-SHA512) database per Case (`cases/<case_id>/vault.db`), plus a lightweight system metadata index.
- Stores:
  - Case metadata & operator notes
  - `authorised_scopes` (CIDRs, domains, authorisation reference ID, expiry)
  - `tool_runs` (capability ID, exact JSON `argv`, scope decision, start/end UTC timestamps, exit code, stdout/stderr SHA-256)
  - `evidence_items` (imported files, captures, parsed outputs, SHA-256 digest, source URI/origin, confidence level `LOW | MEDIUM | HIGH | VERIFIED`)
  - `entities` & `entity_relations` (IPs, domains, certificates, hashes, CVEs, ATT&CK techniques)
  - `audit_log` (append-only via SQLite `BEFORE UPDATE` / `BEFORE DELETE` abort triggers)

### 3.5 Network Mode State Machine

| Mode | `PASSIVE_LOCAL` | `PASSIVE_PUBLIC` | `ACTIVE_TARGET` | Host `nftables` Policy |
| :--- | :---: | :---: | :---: | :--- |
| `AIRGAPPED` | Allowed | **Blocked** | **Blocked** | Drop all non-loopback outbound & inbound traffic |
| `PASSIVE_ONLY` *(Default)* | Allowed | Allowed (disclosed) | **Blocked** | Allow standard outbound DNS/HTTPS/WHOIS for authorised passive lookups; block raw active scan profiles |
| `AUTHORISED_ACTIVE` | Allowed | Allowed | **Allowed if Scope Guard passes** | Outbound permitted; every active tool run still gated by Scope Guard & Case scope |

---

## 4. Functional & Non-Functional Requirements Summary

- **FR-01 (Capability Transparency):** Every UI capability reads status from Capability Registry; broken capabilities surface exact error output.
- **FR-02 (Scope Enforcement):** Active tools cannot run without an active Case and matching unexpired scope entry.
- **FR-03 (Evidence Integrity):** Every tool output and imported artifact gets a SHA-256 hash at ingest and supports one-click integrity re-verification.
- **FR-04 (Non-Executing Analysis):** Malware/suspicious binary inspection uses static analysis only (`file`, `strings`, `readelf`, `yara`, `exiftool`); executing untrusted samples is prohibited.
- **FR-05 (Report Export):** Cases export deterministic Markdown and PDF reports containing scope metadata, evidence hashes, confidence ratings, and entity graphs.
- **NFR-01 (Zero Undisclosed Telemetry):** No background analytics, crash uploads, or update pings without explicit user initiation.
- **NFR-02 (Reproducibility):** Core schemas, `.deb` packages, and Stage 11 `live-build` configs build deterministically from version-controlled definitions.
