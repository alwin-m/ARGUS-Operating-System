"""Typed data models for the Megamind OS Capability Registry."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum


class NetworkMode(StrEnum):
    PASSIVE_LOCAL = "PASSIVE_LOCAL"
    PASSIVE_PUBLIC = "PASSIVE_PUBLIC"
    ACTIVE_TARGET = "ACTIVE_TARGET"


class CapabilityStatus(StrEnum):
    AVAILABLE = "AVAILABLE"
    DEGRADED = "DEGRADED"
    UNAVAILABLE = "UNAVAILABLE"


@dataclass(frozen=True)
class BinaryDependency:
    name: str
    debian_package: str
    min_version: str | None = None
    optional: bool = False


@dataclass(frozen=True)
class DependencySpec:
    binaries: tuple[BinaryDependency, ...] = ()
    python_modules: tuple[str, ...] = ()
    files: tuple[str, ...] = ()


@dataclass(frozen=True)
class SelfTestSpec:
    command: tuple[str, ...]
    timeout_seconds: int
    offline_safe: bool
    expected_exit_code: int = 0
    expected_stdout_substring: str | None = None


@dataclass(frozen=True)
class SandboxSpec:
    isolator: str
    allow_network: bool
    readonly_root: bool
    allowed_flags: tuple[str, ...] = ()


@dataclass(frozen=True)
class CapabilityManifest:
    id: str
    name: str
    version: str
    category: str
    description: str
    network_mode: NetworkMode
    dependencies: DependencySpec
    self_test: SelfTestSpec
    sandbox: SandboxSpec
    disclosed_endpoints: tuple[str, ...] = ()
    source_path: str = ""


@dataclass(frozen=True)
class CapabilityEvaluation:
    manifest: CapabilityManifest
    status: CapabilityStatus
    summary: str
    missing_dependencies: tuple[str, ...] = field(default_factory=tuple)
    self_test_exit_code: int | None = None
    self_test_output: str = ""
    duration_ms: int = 0
    checked_at_utc: str = ""
