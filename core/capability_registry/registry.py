"""Manifest loader and live self-test evaluator for Megamind OS."""

from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
import sys
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from core.capability_registry.models import (
    BinaryDependency,
    CapabilityEvaluation,
    CapabilityManifest,
    CapabilityStatus,
    DependencySpec,
    NetworkMode,
    SandboxSpec,
    SelfTestSpec,
)


class ManifestValidationError(ValueError):
    """Raised when a capability manifest violates the Stage 2 contract."""


def _parse_manifest(raw: dict[str, Any], source_path: Path) -> CapabilityManifest:
    required = (
        "id",
        "name",
        "version",
        "category",
        "description",
        "network_mode",
        "dependencies",
        "self_test",
        "sandbox",
    )
    for field_name in required:
        if field_name not in raw:
            raise ManifestValidationError(
                f"{source_path.name}: missing required field '{field_name}'"
            )

    try:
        network_mode = NetworkMode(raw["network_mode"])
    except ValueError as exc:
        raise ManifestValidationError(
            f"{source_path.name}: invalid network_mode '{raw['network_mode']}'"
        ) from exc

    disclosed = tuple(str(ep) for ep in raw.get("disclosed_endpoints", []))
    if network_mode == NetworkMode.PASSIVE_PUBLIC and not disclosed:
        raise ManifestValidationError(
            f"{source_path.name}: PASSIVE_PUBLIC requires non-empty disclosed_endpoints"
        )

    deps_raw = raw["dependencies"]
    binaries = tuple(
        BinaryDependency(
            name=str(item["name"]),
            debian_package=str(item["debian_package"]),
            min_version=item.get("min_version"),
            optional=bool(item.get("optional", False)),
        )
        for item in deps_raw.get("binaries", [])
    )
    deps = DependencySpec(
        binaries=binaries,
        python_modules=tuple(str(m) for m in deps_raw.get("python_modules", [])),
        files=tuple(str(f) for f in deps_raw.get("files", [])),
    )

    st_raw = raw["self_test"]
    if st_raw.get("offline_safe") is not True:
        raise ManifestValidationError(f"{source_path.name}: self_test.offline_safe must be true")
    command = tuple(str(arg) for arg in st_raw.get("command", []))
    if not command:
        raise ManifestValidationError(f"{source_path.name}: self_test.command cannot be empty")

    self_test = SelfTestSpec(
        command=command,
        timeout_seconds=int(st_raw["timeout_seconds"]),
        offline_safe=True,
        expected_exit_code=int(st_raw.get("expected_exit_code", 0)),
        expected_stdout_substring=st_raw.get("expected_stdout_substring"),
    )

    sb_raw = raw["sandbox"]
    allow_network = bool(sb_raw["allow_network"])
    if network_mode == NetworkMode.PASSIVE_LOCAL and allow_network:
        raise ManifestValidationError(
            f"{source_path.name}: PASSIVE_LOCAL must enforce sandbox.allow_network=false"
        )
    sandbox = SandboxSpec(
        isolator=str(sb_raw["isolator"]),
        allow_network=allow_network,
        readonly_root=bool(sb_raw["readonly_root"]),
        allowed_flags=tuple(str(flag) for flag in sb_raw.get("allowed_flags", [])),
    )

    return CapabilityManifest(
        id=str(raw["id"]),
        name=str(raw["name"]),
        version=str(raw["version"]),
        category=str(raw["category"]),
        description=str(raw["description"]),
        network_mode=network_mode,
        dependencies=deps,
        self_test=self_test,
        sandbox=sandbox,
        disclosed_endpoints=disclosed,
        source_path=str(source_path),
    )


def _resolve_binary(name: str) -> str | None:
    if name in ("python", "python3"):
        return sys.executable
    return shutil.which(name)


def _resolve_command(command: tuple[str, ...]) -> list[str]:
    resolved_exe = _resolve_binary(command[0])
    executable = resolved_exe if resolved_exe is not None else command[0]
    return [executable, *command[1:]]


class CapabilityRegistry:
    """Loads declarative manifests and runs real dependency + self-test probes."""

    def __init__(self, manifests_dir: Path, repo_root: Path | None = None) -> None:
        self._manifests_dir = manifests_dir
        self._repo_root = repo_root or manifests_dir.parent.parent

    def load_manifests(self) -> list[CapabilityManifest]:
        if not self._manifests_dir.is_dir():
            return []
        manifests: list[CapabilityManifest] = []
        for path in sorted(self._manifests_dir.glob("*.json")):
            raw = json.loads(path.read_text(encoding="utf-8"))
            manifests.append(_parse_manifest(raw, path))
        return manifests

    def evaluate_one(self, manifest: CapabilityManifest) -> CapabilityEvaluation:
        started = time.monotonic()
        checked_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        missing_required: list[str] = []
        missing_optional: list[str] = []

        for binary in manifest.dependencies.binaries:
            if _resolve_binary(binary.name) is None:
                desc = f"binary '{binary.name}' (Debian pkg: {binary.debian_package})"
                if binary.optional:
                    missing_optional.append(desc)
                else:
                    missing_required.append(desc)

        for mod_name in manifest.dependencies.python_modules:
            if importlib.util.find_spec(mod_name) is None:
                missing_required.append(f"python module '{mod_name}'")

        for file_rel in manifest.dependencies.files:
            candidate = Path(file_rel)
            if not candidate.is_absolute():
                candidate = self._repo_root / file_rel
            if not candidate.exists():
                missing_required.append(f"file '{file_rel}'")

        if missing_required:
            elapsed = int((time.monotonic() - started) * 1000)
            return CapabilityEvaluation(
                manifest=manifest,
                status=CapabilityStatus.UNAVAILABLE,
                summary="Missing dependency: " + "; ".join(missing_required),
                missing_dependencies=tuple(missing_required),
                duration_ms=elapsed,
                checked_at_utc=checked_at,
            )

        argv = _resolve_command(manifest.self_test.command)
        try:
            proc = subprocess.run(  # noqa: S603
                argv,
                cwd=str(self._repo_root),
                capture_output=True,
                text=True,
                timeout=manifest.self_test.timeout_seconds,
                check=False,
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            elapsed = int((time.monotonic() - started) * 1000)
            return CapabilityEvaluation(
                manifest=manifest,
                status=CapabilityStatus.UNAVAILABLE,
                summary=f"Self-test execution failed: {exc}",
                duration_ms=elapsed,
                checked_at_utc=checked_at,
            )

        elapsed = int((time.monotonic() - started) * 1000)
        combined_output = "\n".join(
            part for part in (proc.stdout.strip(), proc.stderr.strip()) if part
        )

        if proc.returncode != manifest.self_test.expected_exit_code:
            return CapabilityEvaluation(
                manifest=manifest,
                status=CapabilityStatus.UNAVAILABLE,
                summary=(
                    f"Self-test exited {proc.returncode} "
                    f"(expected {manifest.self_test.expected_exit_code})"
                ),
                self_test_exit_code=proc.returncode,
                self_test_output=combined_output,
                duration_ms=elapsed,
                checked_at_utc=checked_at,
            )

        expected_substr = manifest.self_test.expected_stdout_substring
        if expected_substr and expected_substr not in proc.stdout:
            return CapabilityEvaluation(
                manifest=manifest,
                status=CapabilityStatus.UNAVAILABLE,
                summary=f"Self-test stdout missing expected marker '{expected_substr}'",
                self_test_exit_code=proc.returncode,
                self_test_output=combined_output,
                duration_ms=elapsed,
                checked_at_utc=checked_at,
            )

        if missing_optional:
            return CapabilityEvaluation(
                manifest=manifest,
                status=CapabilityStatus.DEGRADED,
                summary="Available with missing optional deps: " + "; ".join(missing_optional),
                missing_dependencies=tuple(missing_optional),
                self_test_exit_code=proc.returncode,
                self_test_output=combined_output,
                duration_ms=elapsed,
                checked_at_utc=checked_at,
            )

        return CapabilityEvaluation(
            manifest=manifest,
            status=CapabilityStatus.AVAILABLE,
            summary="All dependencies verified and self-test passed",
            self_test_exit_code=proc.returncode,
            self_test_output=combined_output,
            duration_ms=elapsed,
            checked_at_utc=checked_at,
        )

    def evaluate_all(self) -> list[CapabilityEvaluation]:
        return [self.evaluate_one(manifest) for manifest in self.load_manifests()]

    def evaluate_all_parallel(
        self,
        on_progress: Callable[[int, int, CapabilityEvaluation], None] | None = None,
        max_workers: int = 4,
    ) -> list[CapabilityEvaluation]:
        manifests = self.load_manifests()
        total = len(manifests)
        if total == 0:
            return []

        results_by_index: dict[int, CapabilityEvaluation] = {}
        worker_count = min(max_workers, total)
        with ThreadPoolExecutor(max_workers=worker_count) as pool:
            future_map = {
                pool.submit(self.evaluate_one, manifest): idx
                for idx, manifest in enumerate(manifests)
            }
            completed = 0
            for future in as_completed(future_map):
                idx = future_map[future]
                evaluation = future.result()
                results_by_index[idx] = evaluation
                completed += 1
                if on_progress is not None:
                    on_progress(completed, total, evaluation)

        return [results_by_index[i] for i in range(total)]
