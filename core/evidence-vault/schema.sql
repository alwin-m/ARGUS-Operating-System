-- Megamind OS Evidence Vault Schema (SQLite 3 / SQLCipher compatible)
-- Stage 2 Specification: Cases, Authorised Scopes, Tool Runs, Evidence, Entities, and Append-Only Audit Log.

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS cases (
    case_id         TEXT PRIMARY KEY,
    title           TEXT NOT NULL CHECK (length(trim(title)) >= 3),
    description     TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL CHECK (status IN ('OPEN', 'PAUSED', 'CLOSED', 'ARCHIVED')) DEFAULT 'OPEN',
    created_at_utc  TEXT NOT NULL,
    updated_at_utc  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS authorised_scopes (
    scope_id                TEXT PRIMARY KEY,
    case_id                 TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
    kind                    TEXT NOT NULL CHECK (kind IN ('ipv4', 'ipv6', 'cidr', 'exact_domain', 'wildcard_subdomain')),
    pattern                 TEXT NOT NULL CHECK (length(trim(pattern)) >= 1),
    authorization_ref       TEXT NOT NULL CHECK (length(trim(authorization_ref)) >= 3),
    allow_rfc1918_resolution INTEGER NOT NULL CHECK (allow_rfc1918_resolution IN (0, 1)) DEFAULT 0,
    expires_at_utc          TEXT,
    enabled                 INTEGER NOT NULL CHECK (enabled IN (0, 1)) DEFAULT 1,
    created_at_utc          TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scopes_case_enabled
    ON authorised_scopes(case_id, enabled);

CREATE TABLE IF NOT EXISTS tool_runs (
    run_id              TEXT PRIMARY KEY,
    case_id             TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
    capability_id       TEXT NOT NULL,
    network_mode        TEXT NOT NULL CHECK (network_mode IN ('PASSIVE_LOCAL', 'PASSIVE_PUBLIC', 'ACTIVE_TARGET')),
    global_network_mode TEXT NOT NULL CHECK (global_network_mode IN ('AIRGAPPED', 'PASSIVE_ONLY', 'AUTHORISED_ACTIVE')),
    argv_json           TEXT NOT NULL,
    scope_decision      TEXT NOT NULL CHECK (scope_decision IN ('ALLOW', 'DENY')),
    scope_reason        TEXT NOT NULL,
    started_at_utc      TEXT NOT NULL,
    finished_at_utc     TEXT,
    exit_code           INTEGER,
    stdout_sha256       TEXT,
    stderr_sha256       TEXT,
    sandbox_isolator    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tool_runs_case_time
    ON tool_runs(case_id, started_at_utc);

CREATE TABLE IF NOT EXISTS evidence_items (
    evidence_id     TEXT PRIMARY KEY,
    case_id         TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
    run_id          TEXT REFERENCES tool_runs(run_id) ON DELETE SET NULL,
    item_type       TEXT NOT NULL CHECK (item_type IN (
                        'RAW_COMMAND_OUTPUT',
                        'IMPORTED_FILE',
                        'PCAP_CAPTURE',
                        'OSINT_RECORD',
                        'CTI_REPORT',
                        'STATIC_ANALYSIS',
                        'OPERATOR_NOTE'
                    )),
    title           TEXT NOT NULL CHECK (length(trim(title)) >= 1),
    source_ref      TEXT NOT NULL,
    storage_relpath TEXT,
    sha256_digest   TEXT NOT NULL CHECK (length(sha256_digest) = 64),
    size_bytes      INTEGER NOT NULL CHECK (size_bytes >= 0),
    confidence      TEXT NOT NULL CHECK (confidence IN ('LOW', 'MEDIUM', 'HIGH', 'VERIFIED')),
    collected_at_utc TEXT NOT NULL,
    metadata_json   TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_evidence_case_type
    ON evidence_items(case_id, item_type);

CREATE INDEX IF NOT EXISTS idx_evidence_sha256
    ON evidence_items(sha256_digest);

CREATE TABLE IF NOT EXISTS entities (
    entity_id       TEXT PRIMARY KEY,
    case_id         TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
    entity_type     TEXT NOT NULL CHECK (entity_type IN (
                        'IP', 'CIDR', 'DOMAIN', 'URL', 'ASN',
                        'CERTIFICATE_SHA256', 'FILE_SHA256',
                        'CVE', 'ATTACK_TECHNIQUE', 'ORG', 'EMAIL'
                    )),
    canonical_value TEXT NOT NULL,
    confidence      TEXT NOT NULL CHECK (confidence IN ('LOW', 'MEDIUM', 'HIGH', 'VERIFIED')),
    first_seen_utc  TEXT NOT NULL,
    last_seen_utc   TEXT NOT NULL,
    attributes_json TEXT NOT NULL DEFAULT '{}',
    UNIQUE(case_id, entity_type, canonical_value)
);

CREATE TABLE IF NOT EXISTS entity_relations (
    relation_id     TEXT PRIMARY KEY,
    case_id         TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
    source_entity_id TEXT NOT NULL REFERENCES entities(entity_id) ON DELETE CASCADE,
    target_entity_id TEXT NOT NULL REFERENCES entities(entity_id) ON DELETE CASCADE,
    relation_type   TEXT NOT NULL,
    evidence_id     TEXT REFERENCES evidence_items(evidence_id) ON DELETE SET NULL,
    confidence      TEXT NOT NULL CHECK (confidence IN ('LOW', 'MEDIUM', 'HIGH', 'VERIFIED')),
    observed_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
    audit_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    event_time_utc  TEXT NOT NULL,
    case_id         TEXT,
    actor           TEXT NOT NULL,
    event_type      TEXT NOT NULL CHECK (event_type IN (
                        'CASE_CREATED', 'SCOPE_ADDED', 'SCOPE_DISABLED',
                        'SCOPE_ALLOWED', 'SCOPE_DENIED',
                        'TOOL_EXECUTED', 'EVIDENCE_INGESTED',
                        'EVIDENCE_VERIFIED', 'NETWORK_MODE_CHANGED',
                        'CAPABILITY_CHECK_FAILED'
                    )),
    detail_json     TEXT NOT NULL
);

-- Tamper-evidence: prevent in-place modification or deletion of audit history.
CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_update
BEFORE UPDATE ON audit_log
BEGIN
    SELECT RAISE(ABORT, 'audit_log is append-only: UPDATE is forbidden');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_delete
BEFORE DELETE ON audit_log
BEGIN
    SELECT RAISE(ABORT, 'audit_log is append-only: DELETE is forbidden');
END;
