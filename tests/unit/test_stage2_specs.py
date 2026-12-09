"""Stage 2 specification validation tests (JSON schemas + Evidence Vault SQL DDL)."""

from __future__ import annotations

import hashlib
import json
import sqlite3
import unittest
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
CAPABILITY_SCHEMA_PATH = ROOT / "docs" / "specs" / "capability-manifest.schema.json"
SCOPE_SCHEMA_PATH = ROOT / "docs" / "specs" / "scope-policy.schema.json"
VAULT_SQL_PATH = ROOT / "core" / "evidence-vault" / "schema.sql"


def validate_manifest_rules(manifest: dict[str, Any], schema: dict[str, Any]) -> list[str]:
    """Validate a capability manifest against core schema rules using stdlib."""
    errors: list[str] = []
    required = schema["required"]
    for key in required:
        if key not in manifest:
            errors.append(f"Missing required field: {key}")

    allowed_modes = set(schema["properties"]["network_mode"]["enum"])
    if manifest.get("network_mode") not in allowed_modes:
        errors.append(f"Invalid network_mode: {manifest.get('network_mode')}")

    if manifest.get("network_mode") == "PASSIVE_LOCAL":
        if manifest.get("sandbox", {}).get("allow_network") is not False:
            errors.append("PASSIVE_LOCAL capabilities must set sandbox.allow_network=false")

    if manifest.get("network_mode") == "PASSIVE_PUBLIC":
        endpoints = manifest.get("disclosed_endpoints")
        if not isinstance(endpoints, list) or len(endpoints) == 0:
            errors.append("PASSIVE_PUBLIC capabilities must declare disclosed_endpoints")

    self_test = manifest.get("self_test", {})
    if self_test.get("offline_safe") is not True:
        errors.append("self_test.offline_safe must be true")
    if not isinstance(self_test.get("command"), list) or not self_test.get("command"):
        errors.append("self_test.command must be a non-empty argv array")

    return errors


class TestStage2Specs(unittest.TestCase):
    def test_schemas_are_valid_json_draft_2020_12(self) -> None:
        for path in (CAPABILITY_SCHEMA_PATH, SCOPE_SCHEMA_PATH):
            with self.subTest(schema=path.name):
                self.assertTrue(path.is_file(), f"Missing schema file: {path}")
                data = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(
                    data.get("$schema"),
                    "https://json-schema.org/draft/2020-12/schema",
                )
                self.assertIn("properties", data)
                self.assertIn("required", data)

    def test_capability_manifest_contract_rules(self) -> None:
        schema = json.loads(CAPABILITY_SCHEMA_PATH.read_text(encoding="utf-8"))

        valid_local = {
            "id": "cti.static.yara",
            "name": "YARA Static Scanner",
            "version": "1.0.0",
            "category": "cti",
            "description": "Non-executing static YARA rule matcher inside bwrap sandbox.",
            "network_mode": "PASSIVE_LOCAL",
            "dependencies": {
                "binaries": [{"name": "yara", "debian_package": "yara"}]
            },
            "self_test": {
                "command": ["yara", "--version"],
                "timeout_seconds": 5,
                "offline_safe": True,
            },
            "sandbox": {
                "isolator": "bwrap",
                "allow_network": False,
                "readonly_root": True,
            },
        }
        self.assertEqual(validate_manifest_rules(valid_local, schema), [])

        invalid_public_no_disclosure = dict(valid_local)
        invalid_public_no_disclosure["network_mode"] = "PASSIVE_PUBLIC"
        self.assertTrue(validate_manifest_rules(invalid_public_no_disclosure, schema))

        invalid_local_network = {
            **valid_local,
            "sandbox": {"isolator": "bwrap", "allow_network": True, "readonly_root": True},
        }
        self.assertTrue(validate_manifest_rules(invalid_local_network, schema))

    def test_evidence_vault_schema_constraints_and_audit_immutability(self) -> None:
        self.assertTrue(VAULT_SQL_PATH.is_file(), f"Missing SQL schema: {VAULT_SQL_PATH}")
        ddl = VAULT_SQL_PATH.read_text(encoding="utf-8")

        conn = sqlite3.connect(":memory:")
        try:
            conn.executescript(ddl)
            tables = {
                row[0]
                for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                ).fetchall()
            }
            expected_tables = {
                "cases",
                "authorised_scopes",
                "tool_runs",
                "evidence_items",
                "entities",
                "entity_relations",
                "audit_log",
            }
            self.assertTrue(expected_tables.issubset(tables))

            now = "2026-12-01T12:00:00Z"
            conn.execute(
                "INSERT INTO cases("
                "case_id, title, description, status, created_at_utc, updated_at_utc"
                ") VALUES (?, ?, ?, ?, ?, ?)",
                ("case_001", "Lab Network Baseline", "Authorised local VM test", "OPEN", now, now),
            )
            conn.execute(
                "INSERT INTO authorised_scopes("
                "scope_id, case_id, kind, pattern, authorization_ref, "
                "allow_rfc1918_resolution, expires_at_utc, enabled, created_at_utc"
                ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    "scope_001",
                    "case_001",
                    "cidr",
                    "192.168.56.0/24",
                    "LAB-AUTH-01",
                    1,
                    None,
                    1,
                    now,
                ),
            )
            conn.execute(
                "INSERT INTO tool_runs("
                "run_id, case_id, capability_id, network_mode, global_network_mode, "
                "argv_json, scope_decision, scope_reason, started_at_utc, finished_at_utc, "
                "exit_code, stdout_sha256, stderr_sha256, sandbox_isolator"
                ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    "run_001",
                    "case_001",
                    "netintel.nmap.inventory",
                    "ACTIVE_TARGET",
                    "AUTHORISED_ACTIVE",
                    json.dumps(["nmap", "-sT", "-Pn", "192.168.56.10"]),
                    "ALLOW",
                    "Matched scope_001 (192.168.56.0/24)",
                    now,
                    now,
                    0,
                    hashlib.sha256(b"open 22/tcp").hexdigest(),
                    hashlib.sha256(b"").hexdigest(),
                    "bwrap",
                ),
            )
            digest = hashlib.sha256(b"sample evidence").hexdigest()
            insert_ev_sql = (
                "INSERT INTO evidence_items("
                "evidence_id, case_id, run_id, item_type, title, source_ref, "
                "storage_relpath, sha256_digest, size_bytes, confidence, "
                "collected_at_utc, metadata_json"
                ") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            )
            conn.execute(
                insert_ev_sql,
                (
                    "ev_001",
                    "case_001",
                    "run_001",
                    "RAW_COMMAND_OUTPUT",
                    "Nmap lab host output",
                    "run_001",
                    "artifacts/run_001.stdout",
                    digest,
                    15,
                    "VERIFIED",
                    now,
                    "{}",
                ),
            )

            # Invalid SHA-256 digest length must be rejected by CHECK constraint.
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute(
                    insert_ev_sql,
                    (
                        "ev_bad",
                        "case_001",
                        None,
                        "OPERATOR_NOTE",
                        "Bad hash",
                        "local",
                        None,
                        "abc",
                        1,
                        "LOW",
                        now,
                        "{}",
                    ),
                )

            # Audit log must reject UPDATE and DELETE via triggers.
            conn.execute(
                "INSERT INTO audit_log(event_time_utc, case_id, actor, event_type, detail_json) "
                "VALUES (?, ?, ?, ?, ?)",
                (now, "case_001", "scope-guard", "SCOPE_ALLOWED", '{"scope_id":"scope_001"}'),
            )
            with self.assertRaises(sqlite3.DatabaseError):
                conn.execute("UPDATE audit_log SET actor = 'tampered' WHERE audit_id = 1")
            with self.assertRaises(sqlite3.DatabaseError):
                conn.execute("DELETE FROM audit_log WHERE audit_id = 1")
        finally:
            conn.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
