"""Stage 3 repository hygiene, workspace layout, and script safety tests."""

from __future__ import annotations

import tomllib
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class TestStage3Repo(unittest.TestCase):
    def test_required_community_and_governance_files_exist(self) -> None:
        required_files = [
            "README.md",
            "LICENSE",
            "ARCHITECTURE.md",
            "SECURITY.md",
            "CONTRIBUTING.md",
            ".gitignore",
            ".gitattributes",
            "pyproject.toml",
            "Cargo.toml",
            ".github/workflows/ci.yml",
            "docs/development-guide.md",
            "packaging/dev-vm/bootstrap-debian.sh",
        ]
        for rel in required_files:
            with self.subTest(file=rel):
                path = ROOT / rel
                self.assertTrue(path.is_file(), f"Missing required file: {rel}")
                self.assertGreater(path.stat().st_size, 0, f"Empty file: {rel}")

    def test_git_repository_initialized_on_main(self) -> None:
        head_file = ROOT / ".git" / "HEAD"
        self.assertTrue(head_file.is_file(), "Git repository not initialized (.git/HEAD missing)")
        self.assertIn("refs/heads/main", head_file.read_text(encoding="utf-8"))

    def test_cargo_workspace_members_exist(self) -> None:
        cargo = tomllib.loads((ROOT / "Cargo.toml").read_text(encoding="utf-8"))
        members = cargo["workspace"]["members"]
        self.assertEqual(members, ["core/scope-guard", "core/tool-runner"])
        for member in members:
            self.assertTrue((ROOT / member / "Cargo.toml").is_file())
            self.assertTrue((ROOT / member / "src" / "lib.rs").is_file())

    def test_bootstrap_script_uses_strict_mode_and_lf_endings(self) -> None:
        script_bytes = (ROOT / "packaging" / "dev-vm" / "bootstrap-debian.sh").read_bytes()
        self.assertNotIn(b"\r\n", script_bytes, "Shell script must use LF line endings, not CRLF")
        script_text = script_bytes.decode("utf-8")
        self.assertIn("set -euo pipefail", script_text)
        self.assertIn("bubblewrap", script_text)
        self.assertIn("sqlcipher", script_text)


if __name__ == "__main__":
    unittest.main(verbosity=2)
