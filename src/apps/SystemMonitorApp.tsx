import { Activity, Cpu, HardDrive, RefreshCw, Server } from 'lucide-react';
import type { HostMetrics, WslEnvironmentStatus } from '../types/argus';

interface SystemMonitorAppProps {
  hostMetrics: HostMetrics | null;
  wslStatus: WslEnvironmentStatus | null;
  onRefresh: () => void;
}

export function SystemMonitorApp({ hostMetrics, wslStatus, onRefresh }: SystemMonitorAppProps) {
  return (
    <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Activity size={20} color="var(--argus-accent)" />
          <h3 style={{ margin: 0 }}>System Monitor (Windows Host & WSL2)</h3>
        </div>
        <button className="argus-btn" onClick={onRefresh}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="argus-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 10 }}>
            <Cpu size={16} /> Windows Host Metrics
          </div>
          {hostMetrics ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
              <div>Hostname: <strong>{hostMetrics.hostname}</strong></div>
              <div>OS: {hostMetrics.osName} {hostMetrics.osVersion}</div>
              <div>CPU Cores: {hostMetrics.cpuCount} logical processors</div>
              <div>CPU Load: {hostMetrics.cpuUsagePercent.toFixed(1)}%</div>
              <div>
                Memory: {hostMetrics.memoryUsedMb.toLocaleString()} MB / {hostMetrics.memoryTotalMb.toLocaleString()} MB
              </div>
            </div>
          ) : (
            <div>Sampling host telemetry...</div>
          )}
        </div>

        <div className="argus-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 10 }}>
            <Server size={16} /> Linux Environment (WSL2)
          </div>
          {wslStatus ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
              <div>WSL2 Installed: <strong>{wslStatus.wslInstalled ? 'Yes' : 'No'}</strong></div>
              <div>Ubuntu Installed: <strong>{wslStatus.ubuntuInstalled ? 'Yes' : 'No'}</strong></div>
              <div>Default Distro: {wslStatus.defaultDistro ?? 'None'}</div>
              <div>Active Distros: {wslStatus.distros.length}</div>
            </div>
          ) : (
            <div>Detecting WSL2...</div>
          )}
        </div>
      </div>

      {hostMetrics && (
        <div className="argus-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 8 }}>
            <HardDrive size={16} /> Host User Storage Paths
          </div>
          <div style={{ fontSize: 12, color: 'var(--argus-text-muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div>Home: {hostMetrics.userHome}</div>
            <div>Desktop: {hostMetrics.desktopDir}</div>
            <div>Documents: {hostMetrics.documentsDir}</div>
            <div>Downloads: {hostMetrics.downloadsDir}</div>
          </div>
        </div>
      )}
    </div>
  );
}
