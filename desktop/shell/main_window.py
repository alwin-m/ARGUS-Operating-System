"""Main Megamind OS Qt 6 Workstation Window driven strictly by the Capability Registry."""

from __future__ import annotations

from pathlib import Path

from PySide6.QtCore import Qt, QThread, QTimer, Signal
from PySide6.QtGui import QCloseEvent, QKeySequence, QShortcut
from PySide6.QtWidgets import (
    QFileDialog,
    QFormLayout,
    QGroupBox,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QPlainTextEdit,
    QProgressBar,
    QPushButton,
    QStackedWidget,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from core.capability_registry import CapabilityEvaluation, CapabilityRegistry, CapabilityStatus
from core.integrity.hasher import inspect_file
from desktop.shell.terminal_widget import TerminalWidget
from desktop.sysmon.telemetry import collect_telemetry


class UnavailableCapabilityPanel(QWidget):
    """Honest diagnostic panel rendered when a capability's dependencies or self-test fail."""

    def __init__(self, evaluation: CapabilityEvaluation, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        layout = QVBoxLayout(self)
        card = QGroupBox("Capability Unavailable — Honest Diagnostic State")
        card.setObjectName("ErrorPanel")
        form = QFormLayout(card)

        status_badge = QLabel(evaluation.status.value)
        status_badge.setObjectName("BadgeUnavailable")

        form.addRow("Capability ID:", QLabel(evaluation.manifest.id))
        form.addRow("Name:", QLabel(evaluation.manifest.name))
        form.addRow("Status:", status_badge)
        form.addRow("Network Mode:", QLabel(evaluation.manifest.network_mode.value))
        form.addRow("Failure Reason:", QLabel(evaluation.summary))

        if evaluation.missing_dependencies:
            deps_box = QPlainTextEdit("\n".join(evaluation.missing_dependencies))
            deps_box.setReadOnly(True)
            deps_box.setMaximumHeight(90)
            form.addRow("Missing Dependencies:", deps_box)

        form.addRow("Self-Test Command:", QLabel(" ".join(evaluation.manifest.self_test.command)))
        if evaluation.self_test_output:
            out_box = QPlainTextEdit(evaluation.self_test_output)
            out_box.setReadOnly(True)
            out_box.setMaximumHeight(120)
            form.addRow("Self-Test Output:", out_box)

        layout.addWidget(card)
        layout.addStretch()


class CapabilityInspectorPanel(QWidget):
    """Live view of all registered capability manifests and their self-test results."""

    def __init__(self, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        layout = QVBoxLayout(self)

        title = QLabel("Capability Registry — Live Self-Test Verification")
        title.setStyleSheet("font-size: 16px; font-weight: 700;")
        subtitle = QLabel(
            "Every Megamind OS module is verified at startup. "
            "Features only become interactive when their dependencies and self-test pass."
        )
        subtitle.setStyleSheet("color: #8b949e;")

        self._table = QTableWidget(0, 6)
        self._table.setHorizontalHeaderLabels(
            ["Capability ID", "Name", "Mode", "Status", "Time (ms)", "Verification Summary"]
        )
        self._table.setAlternatingRowColors(True)
        self._table.setEditTriggers(QTableWidget.EditTrigger.NoEditTriggers)
        self._table.setSelectionBehavior(QTableWidget.SelectionBehavior.SelectRows)
        header = self._table.horizontalHeader()
        header.setSectionResizeMode(0, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(1, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(2, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(3, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(4, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(5, QHeaderView.ResizeMode.Stretch)

        self._detail = QPlainTextEdit()
        self._detail.setReadOnly(True)
        self._detail.setMaximumHeight(160)
        self._detail.setPlaceholderText("Select a row to inspect self-test command and output...")

        self._evaluations: list[CapabilityEvaluation] = []
        self._table.itemSelectionChanged.connect(self._on_select)

        layout.addWidget(title)
        layout.addWidget(subtitle)
        layout.addWidget(self._table)
        layout.addWidget(QLabel("Selected Capability Self-Test Details:"))
        layout.addWidget(self._detail)

    def set_evaluations(self, evaluations: list[CapabilityEvaluation]) -> None:
        self._evaluations = evaluations
        self._table.setRowCount(len(evaluations))
        for row, ev in enumerate(evaluations):
            self._table.setItem(row, 0, QTableWidgetItem(ev.manifest.id))
            self._table.setItem(row, 1, QTableWidgetItem(ev.manifest.name))
            self._table.setItem(row, 2, QTableWidgetItem(ev.manifest.network_mode.value))
            status_item = QTableWidgetItem(ev.status.value)
            if ev.status == CapabilityStatus.AVAILABLE:
                status_item.setForeground(Qt.GlobalColor.green)
            else:
                status_item.setForeground(Qt.GlobalColor.red)
            self._table.setItem(row, 3, status_item)
            self._table.setItem(row, 4, QTableWidgetItem(str(ev.duration_ms)))
            self._table.setItem(row, 5, QTableWidgetItem(ev.summary))
        if evaluations:
            self._table.selectRow(0)

    def _on_select(self) -> None:
        rows = self._table.selectionModel().selectedRows()
        if not rows:
            return
        idx = rows[0].row()
        if idx >= len(self._evaluations):
            return
        ev = self._evaluations[idx]
        lines = [
            f"ID:            {ev.manifest.id} (v{ev.manifest.version})",
            f"Manifest:      {ev.manifest.source_path}",
            f"Self-Test Cmd: {' '.join(ev.manifest.self_test.command)}",
            f"Exit Code:     {ev.self_test_exit_code}",
            f"Checked At:    {ev.checked_at_utc}",
            f"Output:\n{ev.self_test_output or '(none)'}",
        ]
        self._detail.setPlainText("\n".join(lines))


class SystemMonitorPanel(QWidget):
    """Real-time OS telemetry panel backed by desktop.sysmon.telemetry."""

    def __init__(self, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        layout = QVBoxLayout(self)

        title = QLabel("System & Egress Monitor (Live Host Telemetry)")
        title.setStyleSheet("font-size: 16px; font-weight: 700;")

        info_box = QGroupBox("Host & Resource Snapshot")
        form = QFormLayout(info_box)
        self._host_lbl = QLabel("-")
        self._os_lbl = QLabel("-")
        self._cpu_lbl = QLabel("-")
        self._mem_lbl = QLabel("-")
        self._disk_lbl = QLabel("-")
        self._fw_lbl = QLabel("-")
        self._time_lbl = QLabel("-")

        form.addRow("Hostname:", self._host_lbl)
        form.addRow("OS / Kernel / Arch:", self._os_lbl)
        form.addRow("CPU Utilization:", self._cpu_lbl)
        form.addRow("Memory Usage:", self._mem_lbl)
        form.addRow("Root Disk Usage:", self._disk_lbl)
        form.addRow("Firewall / Egress State:", self._fw_lbl)
        form.addRow("Last Sample (UTC):", self._time_lbl)

        self._if_table = QTableWidget(0, 3)
        self._if_table.setHorizontalHeaderLabels(["Interface", "Link Status", "Speed (Mbps)"])
        self._if_table.setAlternatingRowColors(True)
        self._if_table.setEditTriggers(QTableWidget.EditTrigger.NoEditTriggers)
        header = self._if_table.horizontalHeader()
        header.setSectionResizeMode(0, QHeaderView.ResizeMode.Stretch)
        header.setSectionResizeMode(1, QHeaderView.ResizeMode.ResizeToContents)
        header.setSectionResizeMode(2, QHeaderView.ResizeMode.ResizeToContents)

        layout.addWidget(title)
        layout.addWidget(info_box)
        layout.addWidget(QLabel("Network Interfaces:"))
        layout.addWidget(self._if_table)

        self._timer = QTimer(self)
        self._timer.setInterval(2000)
        self._timer.timeout.connect(self.refresh)
        self.refresh()
        self._timer.start()

    def refresh(self) -> None:
        snap = collect_telemetry()
        self._host_lbl.setText(snap.hostname)
        self._os_lbl.setText(f"{snap.os_name} {snap.os_release} ({snap.architecture})")
        self._cpu_lbl.setText(
            f"{snap.cpu_percent:.1f}% across {snap.cpu_count_logical} logical cores"
        )
        self._mem_lbl.setText(
            f"{snap.memory_used_mib} MiB / {snap.memory_total_mib} MiB ({snap.memory_percent:.1f}%)"
        )
        self._disk_lbl.setText(f"{snap.disk_used_gib:.2f} GiB / {snap.disk_total_gib:.2f} GiB")
        self._fw_lbl.setText(snap.firewall_state)
        self._time_lbl.setText(snap.collected_at_utc)

        self._if_table.setRowCount(len(snap.interfaces))
        for row, iface in enumerate(snap.interfaces):
            self._if_table.setItem(row, 0, QTableWidgetItem(iface.name))
            state_item = QTableWidgetItem("UP" if iface.is_up else "DOWN")
            state_item.setForeground(Qt.GlobalColor.green if iface.is_up else Qt.GlobalColor.gray)
            self._if_table.setItem(row, 1, state_item)
            self._if_table.setItem(row, 2, QTableWidgetItem(str(iface.speed_mbps)))


class IntegrityHasherPanel(QWidget):
    """Real non-executing file integrity inspector backed by core.integrity.hasher."""

    def __init__(self, repo_root: Path, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self._repo_root = repo_root
        layout = QVBoxLayout(self)

        title = QLabel("Local File Integrity Hasher (Non-Executing)")
        title.setStyleSheet("font-size: 16px; font-weight: 700;")

        picker = QHBoxLayout()
        self._path_input = QLineEdit()
        self._path_input.setPlaceholderText("Select or enter a local file path to inspect...")
        browse_btn = QPushButton("Browse...")
        hash_btn = QPushButton("Compute Hashes")
        hash_btn.setObjectName("PrimaryButton")
        picker.addWidget(self._path_input)
        picker.addWidget(browse_btn)
        picker.addWidget(hash_btn)

        self._output = QPlainTextEdit()
        self._output.setReadOnly(True)
        self._output.setPlaceholderText("SHA-256, SHA-512, byte size, and UTC mtime appear here...")

        browse_btn.clicked.connect(self._browse)
        hash_btn.clicked.connect(self._run_inspect)
        self._path_input.returnPressed.connect(self._run_inspect)

        layout.addWidget(title)
        layout.addLayout(picker)
        layout.addWidget(self._output)

    def _browse(self) -> None:
        selected, _ = QFileDialog.getOpenFileName(
            self, "Select File for Integrity Hashing", str(self._repo_root)
        )
        if selected:
            self._path_input.setText(selected)
            self._run_inspect()

    def _run_inspect(self) -> None:
        raw = self._path_input.text().strip()
        if not raw:
            self._output.setPlainText("Error: provide a valid file path.")
            return
        try:
            report = inspect_file(Path(raw))
        except OSError as exc:
            self._output.setPlainText(f"Error inspecting file: {exc}")
            return
        self._output.setPlainText(
            "\n".join(
                [
                    f"Path:          {report.path}",
                    f"Size (bytes):  {report.size_bytes}",
                    f"Mode:          {report.mode_octal}",
                    f"Modified UTC:  {report.modified_utc}",
                    f"Inspected UTC: {report.inspected_at_utc}",
                    f"SHA-256:       {report.sha256}",
                    f"SHA-512:       {report.sha512}",
                ]
            )
        )


class BootVerificationWorker(QThread):
    """Runs parallel capability self-tests without blocking the UI thread."""

    step_completed = Signal(int, int, object)
    finished_all = Signal(object)

    def __init__(self, registry: CapabilityRegistry, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self._registry = registry

    def run(self) -> None:
        def _on_progress(done: int, total: int, evaluation: CapabilityEvaluation) -> None:
            self.step_completed.emit(done, total, evaluation)

        results = self._registry.evaluate_all_parallel(on_progress=_on_progress)
        self.finished_all.emit(results)


class BootVerificationPanel(QWidget):
    """Live boot & self-test progress view shown immediately on launch."""

    def __init__(self, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        layout = QVBoxLayout(self)
        layout.setContentsMargins(48, 48, 48, 48)
        layout.setSpacing(14)

        title = QLabel("MEGAMIND OS — LIVE CAPABILITY VERIFICATION")
        title.setStyleSheet("font-size: 18px; font-weight: 700; color: #58a6ff;")
        subtitle = QLabel(
            "Running offline-safe dependency checks and module self-tests before enabling UI..."
        )
        subtitle.setStyleSheet("color: #8b949e;")

        self._progress = QProgressBar()
        self._progress.setRange(0, 0)
        self._progress.setTextVisible(True)
        self._progress.setFormat("Scanning manifests... (%v/%m)")

        self._log = QPlainTextEdit()
        self._log.setReadOnly(True)
        self._log.setPlaceholderText("Waiting for capability checks...")

        layout.addWidget(title)
        layout.addWidget(subtitle)
        layout.addWidget(self._progress)
        layout.addWidget(self._log, stretch=1)

    def reset(self) -> None:
        self._progress.setRange(0, 0)
        self._progress.setValue(0)
        self._log.clear()
        self._log.appendPlainText("[boot] Loading capability manifests...")

    def record_step(self, done: int, total: int, evaluation: CapabilityEvaluation) -> None:
        self._progress.setRange(0, max(total, 1))
        self._progress.setValue(done)
        badge = "OK" if evaluation.status == CapabilityStatus.AVAILABLE else "FAIL"
        self._log.appendPlainText(
            f"[{badge:4s}] {evaluation.manifest.id:26s} "
            f"({evaluation.duration_ms:3d} ms) -> {evaluation.summary}"
        )


class MegamindMainWindow(QMainWindow):
    """Primary Stage 4 desktop workstation window."""

    def __init__(self, repo_root: Path, async_boot: bool = True) -> None:
        super().__init__()
        self._repo_root = repo_root
        self._registry = CapabilityRegistry(repo_root / "tools" / "manifests", repo_root=repo_root)
        self._terminal_widget: TerminalWidget | None = None
        self._worker: BootVerificationWorker | None = None
        self._shortcuts: list[QShortcut] = []

        self.setWindowTitle("Megamind OS — Intelligence Workstation (Stage 4)")
        self.resize(1160, 740)

        root_widget = QWidget()
        self.setCentralWidget(root_widget)
        outer = QVBoxLayout(root_widget)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.setSpacing(0)

        # Top Bar
        top_bar = QWidget()
        top_bar.setObjectName("TopBar")
        top_bar.setFixedHeight(54)
        top_layout = QHBoxLayout(top_bar)
        top_layout.setContentsMargins(16, 8, 16, 8)

        brand_box = QVBoxLayout()
        brand_box.setSpacing(0)
        title_lbl = QLabel("MEGAMIND OS")
        title_lbl.setObjectName("BrandTitle")
        motto_lbl = QLabel("KNOWLEDGE BEFORE ACTION")
        motto_lbl.setObjectName("BrandMotto")
        brand_box.addWidget(title_lbl)
        brand_box.addWidget(motto_lbl)

        self._telemetry_pill = QLabel("Telemetry: sampling...")
        self._telemetry_pill.setStyleSheet("color: #8b949e; padding-right: 12px;")
        self._top_status = QLabel("Initializing...")
        self._top_status.setStyleSheet("color: #58a6ff; font-weight: 600;")
        self._refresh_btn = QPushButton("Re-run Self-Tests (F5)")
        self._refresh_btn.clicked.connect(self.reload_capabilities)

        top_layout.addLayout(brand_box)
        top_layout.addStretch()
        top_layout.addWidget(self._telemetry_pill)
        top_layout.addWidget(self._top_status)
        top_layout.addWidget(self._refresh_btn)

        # Main Stack switches cleanly between Live Boot View and Workstation Shell
        self._root_stack = QStackedWidget()
        self._boot_panel = BootVerificationPanel()
        self._workstation = QWidget()

        ws_layout = QHBoxLayout(self._workstation)
        ws_layout.setContentsMargins(0, 0, 0, 0)
        ws_layout.setSpacing(0)

        nav_container = QWidget()
        nav_container.setFixedWidth(265)
        nav_container.setObjectName("NavContainer")
        nav_layout = QVBoxLayout(nav_container)
        nav_layout.setContentsMargins(8, 8, 8, 8)
        nav_layout.setSpacing(6)

        self._quick_filter = QLineEdit()
        self._quick_filter.setPlaceholderText("Quick jump (Ctrl+K)...")
        self._quick_filter.textChanged.connect(self._filter_nav)
        self._quick_filter.returnPressed.connect(self._activate_first_visible_nav)

        self._nav = QListWidget()
        self._nav.setObjectName("NavRail")
        self._stack = QStackedWidget()
        self._nav.currentRowChanged.connect(self._stack.setCurrentIndex)

        nav_layout.addWidget(self._quick_filter)
        nav_layout.addWidget(self._nav, stretch=1)

        ws_layout.addWidget(nav_container)
        ws_layout.addWidget(self._stack, stretch=1)

        self._root_stack.addWidget(self._boot_panel)
        self._root_stack.addWidget(self._workstation)

        outer.addWidget(top_bar)
        outer.addWidget(self._root_stack, stretch=1)

        self._inspector = CapabilityInspectorPanel()

        self._top_timer = QTimer(self)
        self._top_timer.setInterval(2000)
        self._top_timer.timeout.connect(self._refresh_top_telemetry)
        self._refresh_top_telemetry()
        self._top_timer.start()

        self._bind_shortcuts()

        if async_boot:
            self.reload_capabilities_async()
        else:
            self.reload_capabilities()

    def _bind_shortcuts(self) -> None:
        f5 = QShortcut(QKeySequence("F5"), self)
        f5.activated.connect(self.reload_capabilities)
        ctrl_k = QShortcut(QKeySequence("Ctrl+K"), self)
        ctrl_k.activated.connect(self._focus_quick_jump)
        self._shortcuts.extend([f5, ctrl_k])

        for idx in range(1, 6):
            shortcut = QShortcut(QKeySequence(f"Ctrl+{idx}"), self)
            target_row = idx - 1
            shortcut.activated.connect(lambda r=target_row: self._select_nav_row(r))
            self._shortcuts.append(shortcut)

    def _focus_quick_jump(self) -> None:
        if self._root_stack.currentWidget() is self._workstation:
            self._quick_filter.setFocus()
            self._quick_filter.selectAll()

    def _select_nav_row(self, row: int) -> None:
        if 0 <= row < self._nav.count():
            self._nav.setCurrentRow(row)

    def _filter_nav(self, query: str) -> None:
        needle = query.strip().lower()
        for row in range(self._nav.count()):
            item = self._nav.item(row)
            matches = not needle or needle in item.text().lower()
            item.setHidden(not matches)

    def _activate_first_visible_nav(self) -> None:
        for row in range(self._nav.count()):
            if not self._nav.item(row).isHidden():
                self._nav.setCurrentRow(row)
                break

    def _refresh_top_telemetry(self) -> None:
        snap = collect_telemetry()
        self._telemetry_pill.setText(
            f"CPU {snap.cpu_percent:.0f}% | RAM {snap.memory_used_mib}/{snap.memory_total_mib} MiB"
        )

    def reload_capabilities(self) -> None:
        self._clear_workstation_panels()
        evaluations = self._registry.evaluate_all_parallel()
        self._apply_evaluations(evaluations)

    def reload_capabilities_async(self) -> None:
        if self._worker is not None and self._worker.isRunning():
            return
        self._clear_workstation_panels()
        self._refresh_btn.setEnabled(False)
        self._top_status.setText("Verifying capabilities...")
        self._boot_panel.reset()
        self._root_stack.setCurrentWidget(self._boot_panel)

        self._worker = BootVerificationWorker(self._registry, self)
        self._worker.step_completed.connect(self._boot_panel.record_step)
        self._worker.finished_all.connect(self._on_async_boot_finished)
        self._worker.start()

    def _on_async_boot_finished(self, evaluations: list[CapabilityEvaluation]) -> None:
        self._refresh_btn.setEnabled(True)
        self._apply_evaluations(evaluations)

    def _clear_workstation_panels(self) -> None:
        if self._terminal_widget is not None:
            self._terminal_widget.shutdown()
            self._terminal_widget = None

        while self._stack.count() > 0:
            widget = self._stack.widget(0)
            self._stack.removeWidget(widget)
            if widget is not self._inspector:
                widget.deleteLater()
        self._nav.clear()

    def _apply_evaluations(self, evaluations: list[CapabilityEvaluation]) -> None:
        self._inspector.set_evaluations(evaluations)

        # Always register the live Capability Inspector first.
        self._nav.addItem(QListWidgetItem("Capability Registry"))
        self._stack.addWidget(self._inspector)

        available_count = 0
        for ev in evaluations:
            if ev.status == CapabilityStatus.AVAILABLE:
                available_count += 1
                panel = self._build_panel_for_capability(ev)
                label = f"[OK] {ev.manifest.name}"
            else:
                panel = UnavailableCapabilityPanel(ev)
                label = f"[X]  {ev.manifest.name}"
            self._nav.addItem(QListWidgetItem(label))
            self._stack.addWidget(panel)

        self._top_status.setText(
            f"Capabilities: {available_count}/{len(evaluations)} available"
        )
        self._quick_filter.clear()
        self._nav.setCurrentRow(0)
        self._root_stack.setCurrentWidget(self._workstation)

    def _build_panel_for_capability(self, ev: CapabilityEvaluation) -> QWidget:
        cap_id = ev.manifest.id
        if cap_id == "core.system.telemetry":
            return SystemMonitorPanel()
        if cap_id == "core.integrity.sha256":
            return IntegrityHasherPanel(self._repo_root)
        if cap_id == "core.terminal.embedded":
            self._terminal_widget = TerminalWidget(self._repo_root)
            return self._terminal_widget
        return UnavailableCapabilityPanel(ev)

    def closeEvent(self, event: QCloseEvent) -> None:  # noqa: N802
        self._top_timer.stop()
        if self._worker is not None and self._worker.isRunning():
            self._worker.wait(2000)
        if self._terminal_widget is not None:
            self._terminal_widget.shutdown()
        super().closeEvent(event)
