"""CLI and GUI entrypoint for the Megamind OS Stage 4 Desktop Shell."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from core.capability_registry import CapabilityRegistry


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def run_cli_check(repo_root: Path) -> int:
    registry = CapabilityRegistry(repo_root / "tools" / "manifests", repo_root=repo_root)
    evaluations = registry.evaluate_all()
    for ev in evaluations:
        print(
            f"[{ev.status.value:11s}] {ev.manifest.id:24s} "
            f"({ev.duration_ms}ms) -> {ev.summary}"
        )
    return 0


def run_gui(repo_root: Path) -> int:
    from PySide6.QtWidgets import QApplication

    from desktop.shell.main_window import MegamindMainWindow

    app = QApplication(sys.argv)
    qss_path = repo_root / "desktop" / "theme" / "style.qss"
    if qss_path.is_file():
        app.setStyleSheet(qss_path.read_text(encoding="utf-8"))

    window = MegamindMainWindow(repo_root, async_boot=True)
    window.show()
    window.raise_()
    window.activateWindow()
    return app.exec()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Megamind OS Desktop Workstation")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Run Capability Registry self-tests in CLI mode and exit.",
    )
    args = parser.parse_args(argv)
    root = _repo_root()
    if args.check:
        return run_cli_check(root)
    return run_gui(root)


if __name__ == "__main__":
    raise SystemExit(main())
