"""Real OS telemetry collector backed by psutil and stdlib."""

from __future__ import annotations

import os
import platform
import shutil
import socket
import subprocess
from dataclasses import dataclass
from datetime import UTC, datetime

import psutil


@dataclass(frozen=True)
class InterfaceState:
    name: str
    is_up: bool
    speed_mbps: int


@dataclass(frozen=True)
class SystemTelemetry:
    hostname: str
    os_name: str
    os_release: str
    architecture: str
    cpu_count_logical: int
    cpu_percent: float
    memory_used_mib: int
    memory_total_mib: int
    memory_percent: float
    disk_used_gib: float
    disk_total_gib: float
    firewall_state: str
    interfaces: tuple[InterfaceState, ...]
    collected_at_utc: str


def _detect_firewall_state() -> str:
    system = platform.system()
    if system == "Linux":
        nft = shutil.which("nft")
        if nft is None:
            return "UNKNOWN (nftables binary not installed)"
        try:
            proc = subprocess.run(  # noqa: S603
                [nft, "list", "tables"],
                capture_output=True,
                text=True,
                timeout=2,
                check=False,
            )
            if proc.returncode == 0:
                tables = [line.strip() for line in proc.stdout.splitlines() if line.strip()]
                return f"nftables active ({len(tables)} tables)"
            return f"nftables unprivileged/unconfigured (exit {proc.returncode})"
        except OSError as exc:
            return f"nftables check error: {exc}"
    return f"Host OS ({system}) — Megamind nftables policy applies on Debian target"


def collect_telemetry() -> SystemTelemetry:
    vm = psutil.virtual_memory()
    root_path = os.path.abspath(os.sep)
    disk = psutil.disk_usage(root_path)
    if_stats = psutil.net_if_stats()
    interfaces = tuple(
        InterfaceState(name=name, is_up=bool(stat.isup), speed_mbps=int(stat.speed))
        for name, stat in sorted(if_stats.items())
    )
    return SystemTelemetry(
        hostname=socket.gethostname(),
        os_name=platform.system(),
        os_release=platform.release(),
        architecture=platform.machine(),
        cpu_count_logical=psutil.cpu_count(logical=True) or 1,
        cpu_percent=float(psutil.cpu_percent(interval=None)),
        memory_used_mib=int(vm.used // (1024 * 1024)),
        memory_total_mib=int(vm.total // (1024 * 1024)),
        memory_percent=float(vm.percent),
        disk_used_gib=round(disk.used / (1024**3), 2),
        disk_total_gib=round(disk.total / (1024**3), 2),
        firewall_state=_detect_firewall_state(),
        interfaces=interfaces,
        collected_at_utc=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
    )


if __name__ == "__main__":
    snap = collect_telemetry()
    print(f"TELEMETRY_OK host={snap.hostname} os={snap.os_name} cpu={snap.cpu_count_logical}")
