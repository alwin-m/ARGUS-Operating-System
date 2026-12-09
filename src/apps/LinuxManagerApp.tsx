import { CheckCircle2, Copy, RefreshCw, Server, Terminal, TriangleAlert } from 'lucide-react';
import type { WslEnvironmentStatus } from '../types/argus';

interface LinuxManagerAppProps {
  wslStatus: WslEnvironmentStatus | null;
  checking: boolean;
  onRefresh: () => void;
  onOpenTerminal: (distro?: string) => void;
  onNotify: (title: string, body: string) => void;
}

export function LinuxManagerApp({
  wslStatus,
  checking,
  onRefresh,
  onOpenTerminal,
  onNotify,
}: LinuxManagerAppProps) {
  const copyInstallCmd = async () => {
    try {
      await navigator.clipboard.writeText('wsl --install -d Ubuntu');
      onNotify('Copied Setup Command', 'Run "wsl --install -d Ubuntu" in an Administrator PowerShell.');
    } catch {
      onNotify('Setup Command', 'Run: wsl --install -d Ubuntu');
    }
  };

  return (
    <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Server size={20} color="var(--argus-accent)" />
          <div>
            <h3 style={{ margin: 0 }}>WSL2 & Ubuntu Linux Environment</h3>
            <div style={{ fontSize: 12, color: 'var(--argus-text-muted)' }}>
              Real detection via Windows Subsystem for Linux (`wsl.exe`)
            </div>
          </div>
        </div>
        <button className="argus-btn argus-btn-primary" onClick={onRefresh} disabled={checking}>
          <RefreshCw size={14} /> {checking ? 'Detecting...' : 'Retry Detection'}
        </button>
      </div>

      {!wslStatus ? (
        <div className="argus-card">Checking WSL2 environment...</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <div className="argus-card">
              <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>WSL2 Status</div>
              <div style={{ marginTop: 4, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                {wslStatus.wslInstalled ? (
                  <>
                    <CheckCircle2 size={15} color="#34d399" /> Installed
                  </>
                ) : (
                  <>
                    <TriangleAlert size={15} color="#fbbf24" /> Not Installed
                  </>
                )}
              </div>
            </div>
            <div className="argus-card">
              <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>Default Distribution</div>
              <div style={{ marginTop: 4, fontWeight: 700 }}>{wslStatus.defaultDistro ?? 'None detected'}</div>
            </div>
            <div className="argus-card">
              <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>Ubuntu Availability</div>
              <div style={{ marginTop: 4, fontWeight: 700 }}>
                {wslStatus.ubuntuInstalled ? 'Installed' : 'Not Installed'}
              </div>
            </div>
          </div>

          <div className="argus-card">
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Live System Report</div>
            <pre
              className="selectable"
              style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 12, color: 'var(--argus-text-muted)' }}
            >
              {wslStatus.statusMessage}
            </pre>
          </div>

          {wslStatus.setupRequiredReason && (
            <div
              className="argus-card"
              style={{ borderColor: 'rgba(245, 158, 11, 0.45)', background: 'rgba(245, 158, 11, 0.08)' }}
            >
              <div style={{ fontWeight: 700, color: '#fbbf24', marginBottom: 6 }}>
                Setup Required (Administrator Permission Needed)
              </div>
              <p style={{ margin: '0 0 10px 0', fontSize: 12.5 }}>{wslStatus.setupRequiredReason}</p>
              <ol style={{ margin: '0 0 12px 18px', padding: 0, fontSize: 12.5, lineHeight: 1.6 }}>
                <li>Open Windows Terminal or PowerShell as <strong>Administrator</strong>.</li>
                <li>
                  Run: <code>wsl --install -d Ubuntu</code>
                </li>
                <li>Restart Windows if prompted to enable the Virtual Machine Platform feature.</li>
                <li>Complete the first-boot Ubuntu username/password prompt, then click <strong>Retry Detection</strong>.</li>
              </ol>
              <button className="argus-btn" onClick={copyInstallCmd}>
                <Copy size={14} /> Copy Install Command
              </button>
            </div>
          )}

          {wslStatus.distros.length > 0 && (
            <div className="argus-card">
              <div style={{ fontWeight: 600, marginBottom: 8 }}>Installed Linux Distributions</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {wslStatus.distros.map((d) => (
                  <div
                    key={d.name}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'var(--argus-bg-input)',
                    }}
                  >
                    <div>
                      <strong>{d.name}</strong> {d.isDefault ? '(Default)' : ''}
                      <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)' }}>
                        WSL v{d.version} · State: {d.state}
                      </div>
                    </div>
                    <button className="argus-btn argus-btn-primary" onClick={() => onOpenTerminal(d.name)}>
                      <Terminal size={13} /> Open Shell
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
