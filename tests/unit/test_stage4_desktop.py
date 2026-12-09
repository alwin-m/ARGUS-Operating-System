"""Stage 4 tests: Capability Registry, telemetry, integrity hasher, and offscreen Qt 6 shell."""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path

from core.capability_registry import CapabilityRegistry, CapabilityStatus
from core.capability_registry.registry import ManifestValidationError
from core.integrity.hasher import inspect_file
from core.integrity.hasher import self_test as hasher_self_test
from desktop.shell.__main__ import run_cli_check
from desktop.sysmon.telemetry import collect_telemetry

ROOT = Path(__file__).resolve().parents[2]


class TestStage4CapabilitiesAndDesktop(unittest.TestCase):
    def test_real_manifests_evaluate_honestly(self) -> None:
        registry = CapabilityRegistry(ROOT / "tools" / "manifests", repo_root=ROOT)
        evaluations = {ev.manifest.id: ev for ev in registry.evaluate_all()}

        self.assertIn("core.system.telemetry", evaluations)
        self.assertIn("core.integrity.sha256", evaluations)
        self.assertIn("core.terminal.embedded", evaluations)
        self.assertIn("cti.static.yara", evaluations)

        self.assertEqual(evaluations["core.system.telemetry"].status, CapabilityStatus.AVAILABLE)
        self.assertEqual(evaluations["core.integrity.sha256"].status, CapabilityStatus.AVAILABLE)
        self.assertEqual(evaluations["core.terminal.embedded"].status, CapabilityStatus.AVAILABLE)

        yara_eval = evaluations["cti.static.yara"]
        if shutil.which("yara") is None:
            self.assertEqual(yara_eval.status, CapabilityStatus.UNAVAILABLE)
            self.assertIn("yara", yara_eval.summary.lower())

    def test_missing_dependency_never_reports_available(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            manifests_dir = Path(tmp) / "manifests"
            manifests_dir.mkdir(parents=True)
            manifest = {
                "id": "test.missing.tool",
                "name": "Missing Binary Test",
                "version": "1.0.0",
                "category": "core",
                "description": "Verifies missing binary yields UNAVAILABLE diagnostic state.",
                "network_mode": "PASSIVE_LOCAL",
                "dependencies": {
                    "binaries": [
                        {
                            "name": "nonexistent_binary_xyz_987",
                            "debian_package": "nonexistent-pkg",
                        }
                    ]
                },
                "self_test": {
                    "command": ["nonexistent_binary_xyz_987", "--version"],
                    "timeout_seconds": 2,
                    "offline_safe": True,
                },
                "sandbox": {
                    "isolator": "bwrap",
                    "allow_network": False,
                    "readonly_root": True,
                },
            }
            (manifests_dir / "missing.json").write_text(json.dumps(manifest), encoding="utf-8")

            registry = CapabilityRegistry(manifests_dir, repo_root=ROOT)
            results = registry.evaluate_all()
            self.assertEqual(len(results), 1)
            self.assertEqual(results[0].status, CapabilityStatus.UNAVAILABLE)
            self.assertIn("nonexistent_binary_xyz_987", results[0].summary)

    def test_invalid_manifest_contract_raises_error(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            manifests_dir = Path(tmp) / "manifests"
            manifests_dir.mkdir(parents=True)
            bad_manifest = {
                "id": "test.bad.network",
                "name": "Bad Local Network Flag",
                "version": "1.0.0",
                "category": "core",
                "description": "PASSIVE_LOCAL must not allow network in sandbox.",
                "network_mode": "PASSIVE_LOCAL",
                "dependencies": {"binaries": []},
                "self_test": {
                    "command": ["python3", "--version"],
                    "timeout_seconds": 2,
                    "offline_safe": True,
                },
                "sandbox": {
                    "isolator": "bwrap",
                    "allow_network": True,
                    "readonly_root": True,
                },
            }
            (manifests_dir / "bad.json").write_text(json.dumps(bad_manifest), encoding="utf-8")
            registry = CapabilityRegistry(manifests_dir, repo_root=ROOT)
            with self.assertRaises(ManifestValidationError):
                registry.load_manifests()

    def test_real_system_telemetry_collects_host_data(self) -> None:
        snap = collect_telemetry()
        self.assertTrue(snap.hostname)
        self.assertGreaterEqual(snap.cpu_count_logical, 1)
        self.assertGreater(snap.memory_total_mib, 0)
        self.assertGreater(snap.disk_total_gib, 0)
        self.assertGreater(len(snap.interfaces), 0)

    def test_file_integrity_hasher_computes_exact_digests(self) -> None:
        self.assertTrue(hasher_self_test())
        with tempfile.TemporaryDirectory() as tmp:
            sample_path = Path(tmp) / "sample.bin"
            payload = b"megamind-os-stage4-evidence"
            sample_path.write_bytes(payload)

            report = inspect_file(sample_path)
            self.assertEqual(report.size_bytes, len(payload))
            self.assertEqual(report.sha256, hashlib.sha256(payload).hexdigest())
            self.assertEqual(report.sha512, hashlib.sha512(payload).hexdigest())

    def test_cli_check_runs_cleanly(self) -> None:
        self.assertEqual(run_cli_check(ROOT), 0)

    def test_parallel_evaluation_reports_progress_in_stable_order(self) -> None:
        registry = CapabilityRegistry(ROOT / "tools" / "manifests", repo_root=ROOT)
        seen: list[tuple[int, int, str]] = []
        results = registry.evaluate_all_parallel(
            on_progress=lambda done, total, ev: seen.append((done, total, ev.manifest.id))
        )
        self.assertEqual(len(results), 4)
        self.assertEqual(len(seen), 4)
        self.assertEqual(
            [ev.manifest.id for ev in results],
            sorted(ev.manifest.id for ev in results),
        )

    def test_qt_main_window_renders_capabilities_offscreen(self) -> None:
        os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
        from PySide6.QtWidgets import QApplication

        from desktop.shell.main_window import MegamindMainWindow

        app = QApplication.instance() or QApplication([])
        window = MegamindMainWindow(ROOT, async_boot=False)
        try:
            # Inspector + 4 manifests = 5 navigation entries
            self.assertEqual(window._nav.count(), 5)
            nav_labels = [window._nav.item(i).text() for i in range(window._nav.count())]
            self.assertTrue(any("[OK] System Monitor" in label for label in nav_labels))
            self.assertTrue(any("Local File Integrity Hasher" in label for label in nav_labels))
            self.assertTrue(any("Integrated Operator Terminal" in label for label in nav_labels))
            if shutil.which("yara") is None:
                self.assertTrue(any("[X]  YARA Static" in label for label in nav_labels))

            window._filter_nav("integrity")
            visible = [
                window._nav.item(i).text()
                for i in range(window._nav.count())
                if not window._nav.item(i).isHidden()
            ]
            self.assertEqual(len(visible), 1)
            self.assertIn("Integrity Hasher", visible[0])
            app.processEvents()
        finally:
            window.close()

    def test_qt_async_boot_transitions_to_workstation(self) -> None:
        os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
        from PySide6.QtCore import QEventLoop
        from PySide6.QtWidgets import QApplication

        from desktop.shell.main_window import MegamindMainWindow

        app = QApplication.instance() or QApplication([])
        window = MegamindMainWindow(ROOT, async_boot=True)
        try:
            self.assertIs(window._root_stack.currentWidget(), window._boot_panel)
            loop = QEventLoop()
            assert window._worker is not None
            window._worker.finished_all.connect(lambda _res: loop.quit())
            loop.exec()
            app.processEvents()
            self.assertIs(window._root_stack.currentWidget(), window._workstation)
            self.assertEqual(window._nav.count(), 5)
        finally:
            window.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
