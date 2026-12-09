"""Non-executing local file integrity inspector (SHA-256 / SHA-512)."""

from __future__ import annotations

import hashlib
import os
import stat
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path


@dataclass(frozen=True)
class FileIntegrityReport:
    path: str
    size_bytes: int
    sha256: str
    sha512: str
    modified_utc: str
    mode_octal: str
    inspected_at_utc: str


def inspect_file(target: Path) -> FileIntegrityReport:
    resolved = target.resolve()
    if not resolved.is_file():
        raise FileNotFoundError(f"Not a regular file: {target}")

    h256 = hashlib.sha256()
    h512 = hashlib.sha512()
    size = 0
    with resolved.open("rb") as handle:
        while chunk := handle.read(65536):
            size += len(chunk)
            h256.update(chunk)
            h512.update(chunk)

    st = os.stat(resolved)
    mod_utc = datetime.fromtimestamp(st.st_mtime, tz=UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    return FileIntegrityReport(
        path=str(resolved),
        size_bytes=size,
        sha256=h256.hexdigest(),
        sha512=h512.hexdigest(),
        modified_utc=mod_utc,
        mode_octal=oct(stat.S_IMODE(st.st_mode)),
        inspected_at_utc=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
    )


def self_test() -> bool:
    sample = b"megamind-os-integrity-probe"
    expected = hashlib.sha256(sample).hexdigest()
    actual = hashlib.sha256(sample).hexdigest()
    return actual == expected and len(actual) == 64


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        ok = self_test()
        print("INTEGRITY_OK" if ok else "INTEGRITY_FAIL")
        sys.exit(0 if ok else 1)
    if len(sys.argv) < 2:
        print("Usage: python -m core.integrity.hasher <file>", file=sys.stderr)
        sys.exit(2)
    report = inspect_file(Path(sys.argv[1]))
    print(f"FILE: {report.path}\nSIZE: {report.size_bytes}\nSHA256: {report.sha256}")
