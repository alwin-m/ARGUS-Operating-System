"""Embedded interactive terminal widget backed by QProcess."""

from __future__ import annotations

import platform
import shutil
from pathlib import Path

from PySide6.QtCore import QProcess
from PySide6.QtWidgets import (
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPlainTextEdit,
    QPushButton,
    QVBoxLayout,
    QWidget,
)


def _default_shell() -> tuple[str, list[str]]:
    if platform.system() == "Windows":
        pwsh = shutil.which("powershell.exe") or "cmd.exe"
        if pwsh.lower().endswith("powershell.exe"):
            return pwsh, ["-NoLogo", "-NoExit"]
        return pwsh, []
    bash = shutil.which("bash") or "/bin/sh"
    return bash, ["-i"]


class TerminalWidget(QWidget):
    """Real subprocess-backed terminal panel inside the Megamind OS desktop."""

    def __init__(self, working_dir: Path, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self._working_dir = working_dir
        self._process = QProcess(self)
        self._process.setProcessChannelMode(QProcess.ProcessChannelMode.MergedChannels)
        self._process.setWorkingDirectory(str(working_dir))

        self._status_label = QLabel("Shell: initializing...")
        self._restart_btn = QPushButton("Restart Shell")
        self._clear_btn = QPushButton("Clear")

        header = QHBoxLayout()
        header.addWidget(self._status_label)
        header.addStretch()
        header.addWidget(self._clear_btn)
        header.addWidget(self._restart_btn)

        self._output = QPlainTextEdit()
        self._output.setReadOnly(True)

        self._input = QLineEdit()
        self._input.setPlaceholderText("Enter command and press Enter (e.g. git status, ls, pwd)")
        self._send_btn = QPushButton("Run")
        self._send_btn.setObjectName("PrimaryButton")

        input_row = QHBoxLayout()
        input_row.addWidget(self._input)
        input_row.addWidget(self._send_btn)

        layout = QVBoxLayout(self)
        layout.addLayout(header)
        layout.addWidget(self._output)
        layout.addLayout(input_row)

        self._process.readyReadStandardOutput.connect(self._on_output)
        self._process.started.connect(self._on_started)
        self._process.finished.connect(self._on_finished)
        self._input.returnPressed.connect(self._send_command)
        self._send_btn.clicked.connect(self._send_command)
        self._clear_btn.clicked.connect(self._output.clear)
        self._restart_btn.clicked.connect(self.restart_shell)

        self.start_shell()

    def start_shell(self) -> None:
        if self._process.state() != QProcess.ProcessState.NotRunning:
            return
        program, args = _default_shell()
        self._output.appendPlainText(
            f"[megamind-terminal] starting: {program} (cwd={self._working_dir})"
        )
        self._process.start(program, args)

    def restart_shell(self) -> None:
        if self._process.state() != QProcess.ProcessState.NotRunning:
            self._process.kill()
            self._process.waitForFinished(1000)
        self._output.clear()
        self.start_shell()

    def shutdown(self) -> None:
        if self._process.state() != QProcess.ProcessState.NotRunning:
            self._process.kill()
            self._process.waitForFinished(1000)

    def _on_started(self) -> None:
        self._status_label.setText(f"Shell: running (PID {self._process.processId()})")

    def _on_finished(self, exit_code: int, _exit_status: QProcess.ExitStatus) -> None:
        self._status_label.setText(f"Shell: exited ({exit_code})")
        self._output.appendPlainText(f"\n[megamind-terminal] process exited with code {exit_code}")

    def _on_output(self) -> None:
        raw = bytes(self._process.readAllStandardOutput().data())
        text = raw.decode("utf-8", errors="replace")
        if text:
            self._output.moveCursor(self._output.textCursor().MoveOperation.End)
            self._output.insertPlainText(text)
            self._output.ensureCursorVisible()

    def _send_command(self) -> None:
        cmd = self._input.text()
        if not cmd.strip():
            return
        self._input.clear()
        if self._process.state() == QProcess.ProcessState.NotRunning:
            self.start_shell()
        self._output.appendPlainText(f"> {cmd}")
        self._process.write((cmd + "\n").encode("utf-8"))
