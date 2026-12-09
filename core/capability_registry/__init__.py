"""Declarative Capability Registry with live dependency and self-test verification."""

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
from core.capability_registry.registry import CapabilityRegistry

__all__ = [
    "BinaryDependency",
    "CapabilityEvaluation",
    "CapabilityManifest",
    "CapabilityRegistry",
    "CapabilityStatus",
    "DependencySpec",
    "NetworkMode",
    "SandboxSpec",
    "SelfTestSpec",
]
