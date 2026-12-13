import { Activity, Cpu, HardDrive, Pause, Play, RefreshCw, Server } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PerformanceChart } from '../components/PerformanceChart';
import { argusBridge } from '../services/bridge';
import type { HostMetrics, WslEnvironmentStatus } from '../types/argus';

interface SystemMonitorAppProps {
  hostMetrics: HostMetrics | null;
  wslStatus: WslEnvironmentStatus | null;
  onRefresh: () => void;
}

const MAX_SAMPLES = 30;

export function SystemMonitorApp({ hostMetrics: initialMetrics, wslStatus, onRefresh }: SystemMonitorAppProps) {
  const [metrics, setMetrics] = useState<HostMetrics | null>(initialMetrics);
  const [paused, setPaused] = useState(false);
  const [cpuSeries, setCpuSeries] = useState<number[]>(() =>
    initialMetrics ? [initialMetrics.cpuUsagePercent] : []
  );
  const [memSeries, setMemSeries] = useState<number[]>(() =>
    initialMetrics && initialMetrics.memoryTotalMb > 0
      ? [Number(((initialMetrics.memoryUsedMb / initialMetrics.memoryTotalMb) * 100).toFixed(1))]
      : []
  );

  useEffect(() => {
    if (paused) return;
    let active = true;

    const sample = async () => {
      try {
        const next = await argusBridge.getHostMetrics();
        if (!active) return;
        setMetrics(next);
        setCpuSeries((prev) => [...prev.slice(-(MAX_SAMPLES - 1)), next.cpuUsagePercent]);
        const memPct = next.memoryTotalMb > 0 ? (next.memoryUsedMb / next.memoryTotalMb) * 100 : 0;
        setMemSeries((prev) => [...prev.slice(-(MAX_SAMPLES - 1)), Number(memPct.toFixed(1))]);
      } catch {
        // Keep last valid sample on transient error
      }
    };

    const timer = window.setInterval(() => void sample(), 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [paused]);

  const current = metrics ?? initialMetrics;
  const memPct =
    current && current.memoryTotalMb > 0
      ? ((current.memoryUsedMb / current.memoryTotalMb) * 100).toFixed(1)
      : '0.0';

  return (
    <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Activity size={20} color="var(--argus-accent)" />
          <div>
            <h3 style={{ margin: 0 }}>System Monitor (Windows Host & WSL2)</h3>
            <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)' }}>
              Real-time host telemetry ({paused ? 'Paused' : 'Sampling every 2s'})
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="argus-btn" onClick={() => setPaused((p) => !p)}>
            {paused ? <Play size={14} /> : <Pause size={14} />} {paused ? 'Resume' : 'Pause'}
          </button>
          <button className="argus-btn" onClick={onRefresh}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <PerformanceChart
          title="Host CPU Utilization"
          unit="%"
          samples={cpuSeries}
          strokeColor="#be123c"
          maxValue={100}
        />
        <PerformanceChart
          title="Host Memory Utilization"
          unit="%"
          samples={memSeries}
          strokeColor="#38bdf8"
          maxValue={100}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="argus-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 10 }}>
            <Cpu size={16} /> Windows Host Metrics
          </div>
          {current ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
              <div>Hostname: <strong>{current.hostname}</strong></div>
              <div>OS: {current.osName} {current.osVersion}</div>
              <div>CPU Cores: {current.cpuCount} logical processors</div>
              <div>CPU Load: {current.cpuUsagePercent.toFixed(1)}%</div>
              <div>
                Memory: {current.memoryUsedMb.toLocaleString()} MB / {current.memoryTotalMb.toLocaleString()} MB ({memPct}%)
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

      {current && (
        <div className="argus-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 8 }}>
            <HardDrive size={16} /> Host User Storage Paths
          </div>
          <div style={{ fontSize: 12, color: 'var(--argus-text-muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div>Home: {current.userHome}</div>
            <div>Desktop: {current.desktopDir}</div>
            <div>Documents: {current.documentsDir}</div>
            <div>Downloads: {current.downloadsDir}</div>
          </div>
        </div>
      )}
    </div>
  );
}
