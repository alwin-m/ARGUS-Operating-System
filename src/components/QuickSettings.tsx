import { Moon, Server, Settings, Sun, Wifi } from 'lucide-react';
import type { ArgusPreferences, HostMetrics, WslEnvironmentStatus } from '../types/argus';

interface QuickSettingsProps {
  preferences: ArgusPreferences;
  hostMetrics: HostMetrics | null;
  wslStatus: WslEnvironmentStatus | null;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenLinuxManager: () => void;
}

export function QuickSettings({
  preferences,
  hostMetrics,
  wslStatus,
  onToggleTheme,
  onOpenSettings,
  onOpenLinuxManager,
}: QuickSettingsProps) {
  const isDark = preferences.theme === 'argus-dark';
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;

  return (
    <div className="argus-popover" role="dialog" aria-label="Quick Settings">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <strong>Quick Settings</strong>
        <span style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>
          {hostMetrics ? `${hostMetrics.hostname}` : 'Windows Host'}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
        <button className="argus-btn" onClick={onToggleTheme} style={{ justifyContent: 'center' }}>
          {isDark ? <Moon size={14} /> : <Sun size={14} />}
          {isDark ? 'ARGUS Dark' : 'ARGUS Light'}
        </button>
        <button className="argus-btn" onClick={onOpenLinuxManager} style={{ justifyContent: 'center' }}>
          <Server size={14} />
          {wslStatus?.ubuntuInstalled ? 'Ubuntu Ready' : 'WSL2 Setup'}
        </button>
      </div>

      <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Wifi size={13} /> Network
          </span>
          <span>{online ? 'Connected' : 'Offline'}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Host Memory</span>
          <span>
            {hostMetrics ? `${hostMetrics.memoryUsedMb} / ${hostMetrics.memoryTotalMb} MB` : 'Sampling...'}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Display Resolution</span>
          <span>
            {window.innerWidth} × {window.innerHeight}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
        <button className="argus-btn argus-btn-primary" onClick={onOpenSettings}>
          <Settings size={14} /> All Settings
        </button>
      </div>
    </div>
  );
}
