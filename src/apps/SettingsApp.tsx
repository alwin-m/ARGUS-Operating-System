import { Globe, Image, Info, Monitor, Palette, RotateCcw, Server } from 'lucide-react';
import { useState } from 'react';
import { BUILTIN_WALLPAPERS } from '../app/appCatalog';
import { argusBridge } from '../services/bridge';
import type {
  ArgusPreferences,
  FirefoxIntegrationStatus,
  HostMetrics,
  WslEnvironmentStatus,
} from '../types/argus';

interface SettingsAppProps {
  preferences: ArgusPreferences;
  hostMetrics: HostMetrics | null;
  wslStatus: WslEnvironmentStatus | null;
  firefoxIntegration?: FirefoxIntegrationStatus | null;
  initialTab?: string;
  onUpdatePreferences: (next: ArgusPreferences) => void;
  onResetDefaults: () => void;
  onRefreshSystem?: () => void;
}

export function SettingsApp({
  preferences,
  hostMetrics,
  wslStatus,
  firefoxIntegration,
  initialTab,
  onUpdatePreferences,
  onResetDefaults,
  onRefreshSystem,
}: SettingsAppProps) {
  const [tab, setTab] = useState(initialTab ?? 'personalization');
  const [defaultActionMsg, setDefaultActionMsg] = useState<string | null>(null);

  const handleUploadWallpaper = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdatePreferences({ ...preferences, wallpaperCustomPath: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <aside
        style={{
          width: 195,
          borderRight: '1px solid var(--argus-border)',
          padding: 10,
          background: 'var(--argus-bg-elevated)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <button className="context-item" onClick={() => setTab('personalization')}>
          <Palette size={14} /> Personalization
        </button>
        <button className="context-item" onClick={() => setTab('desktop')}>
          <Monitor size={14} /> Dock & Desktop
        </button>
        <button className="context-item" onClick={() => setTab('default-apps')}>
          <Globe size={14} /> Default Applications
        </button>
        <button className="context-item" onClick={() => setTab('linux')}>
          <Server size={14} /> Linux & System
        </button>
        <button className="context-item" onClick={() => setTab('about')}>
          <Info size={14} /> About ARGUS OS
        </button>
      </aside>

      <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
        {tab === 'personalization' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h3 style={{ margin: 0 }}>Wallpaper & Theme</h3>

            <div className="argus-card">
              <div style={{ fontWeight: 600, marginBottom: 8 }}>Theme Mode</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['argus-dark', 'argus-light'] as const).map((t) => (
                  <button
                    key={t}
                    className={`argus-btn ${preferences.theme === t ? 'argus-btn-primary' : ''}`}
                    onClick={() => onUpdatePreferences({ ...preferences, theme: t })}
                  >
                    {t === 'argus-dark' ? 'ARGUS Dark' : 'ARGUS Light'}
                  </button>
                ))}
              </div>
            </div>

            <div className="argus-card">
              <div style={{ fontWeight: 600, marginBottom: 8 }}>Accent Color</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {['#9f1239', '#be123c', '#3b82f6', '#8b5cf6', '#10b981', '#0ea5e9'].map((color) => (
                  <button
                    key={color}
                    onClick={() => onUpdatePreferences({ ...preferences, accentColor: color })}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: color,
                      border: preferences.accentColor === color ? '2px solid #fff' : 'none',
                      cursor: 'pointer',
                    }}
                    title={color}
                  />
                ))}
              </div>
            </div>

            <div className="argus-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong>Wallpapers</strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <label className="argus-btn" style={{ cursor: 'pointer' }}>
                    <Image size={14} /> Upload Image
                    <input type="file" accept=".jpg,.jpeg,.png,.webp" hidden onChange={handleUploadWallpaper} />
                  </label>
                  {preferences.wallpaperCustomPath && (
                    <button
                      className="argus-btn"
                      onClick={() => onUpdatePreferences({ ...preferences, wallpaperCustomPath: null })}
                    >
                      Restore Built-in
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                {BUILTIN_WALLPAPERS.map((wp) => (
                  <button
                    key={wp.id}
                    className="argus-card"
                    style={{
                      cursor: 'pointer',
                      textAlign: 'left',
                      borderColor:
                        !preferences.wallpaperCustomPath && preferences.wallpaperId === wp.id
                          ? 'var(--argus-accent)'
                          : undefined,
                    }}
                    onClick={() =>
                      onUpdatePreferences({
                        ...preferences,
                        wallpaperId: wp.id,
                        wallpaperCustomPath: null,
                      })
                    }
                  >
                    <div
                      style={{
                        height: 54,
                        borderRadius: 6,
                        background: wp.cssBackground,
                        marginBottom: 8,
                      }}
                    />
                    <div style={{ fontWeight: 600, fontSize: 12.5 }}>{wp.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>{wp.description}</div>
                  </button>
                ))}
              </div>

              <div style={{ marginTop: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 12 }}>Display Mode:</span>
                {(['fill', 'fit', 'stretch', 'center', 'tile'] as const).map((mode) => (
                  <button
                    key={mode}
                    className={`argus-btn ${preferences.wallpaperMode === mode ? 'argus-btn-primary' : ''}`}
                    onClick={() => onUpdatePreferences({ ...preferences, wallpaperMode: mode })}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'desktop' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0 }}>Dock, Clock & Desktop Icons</h3>
            <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <strong>Dock Position:</strong>{' '}
                {(['left', 'bottom'] as const).map((pos) => (
                  <button
                    key={pos}
                    className={`argus-btn ${preferences.dockPosition === pos ? 'argus-btn-primary' : ''}`}
                    style={{ marginLeft: 8 }}
                    onClick={() => onUpdatePreferences({ ...preferences, dockPosition: pos })}
                  >
                    {pos}
                  </button>
                ))}
              </div>
              <div>
                <strong>Clock Format:</strong>{' '}
                <button
                  className="argus-btn"
                  style={{ marginLeft: 8 }}
                  onClick={() => onUpdatePreferences({ ...preferences, clock24h: !preferences.clock24h })}
                >
                  {preferences.clock24h ? '24-Hour Clock' : '12-Hour Clock'}
                </button>
              </div>
              <div>
                <strong>Desktop Icon Size:</strong>{' '}
                {(['small', 'medium', 'large'] as const).map((sz) => (
                  <button
                    key={sz}
                    className={`argus-btn ${preferences.iconSize === sz ? 'argus-btn-primary' : ''}`}
                    style={{ marginLeft: 8 }}
                    onClick={() => onUpdatePreferences({ ...preferences, iconSize: sz })}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <button className="argus-btn argus-btn-danger" onClick={onResetDefaults}>
                <RotateCcw size={14} /> Reset Preferences to Default
              </button>
            </div>
          </div>
        )}

        {tab === 'default-apps' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0 }}>Default Applications & Browser Settings</h3>

            <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong>Default Web Browser</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { id: 'firefox', label: 'Mozilla Firefox (Linux WSL2 Preferred)' },
                  { id: 'firefox-windows', label: 'Mozilla Firefox (Windows Host)' },
                  { id: 'integrated', label: 'ARGUS Integrated WebView' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    className={`argus-btn ${preferences.defaultBrowser === opt.id ? 'argus-btn-primary' : ''}`}
                    onClick={() =>
                      onUpdatePreferences({
                        ...preferences,
                        defaultBrowser: opt.id as ArgusPreferences['defaultBrowser'],
                      })
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 12, color: 'var(--argus-text-muted)' }}>
                Controls HTTP/HTTPS links, desktop URL shortcuts, and Ctrl+Alt+B browser launch.
              </div>
            </div>

            <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <strong>Linux Guest Firefox (WSL2 + WSLg)</strong>
              <div>WSL2 Available: {firefoxIntegration?.linux.wslAvailable ? 'Yes' : 'No'}</div>
              <div>Linux Firefox Installed: {firefoxIntegration?.linux.installed ? 'Yes' : 'No'}</div>
              <div>
                XDG Default Handler:{' '}
                <code>{firefoxIntegration?.linux.defaultBrowserDesktop ?? 'Not set / Unavailable'}</code>
              </div>
              <div>
                HTTPS MIME Handler:{' '}
                <code>{firefoxIntegration?.linux.mimeHttpHandler ?? 'Not set / Unavailable'}</code>
              </div>
              <div style={{ fontSize: 12, color: 'var(--argus-text-muted)' }}>
                {firefoxIntegration?.linux.guidance ?? 'Checking Linux Firefox status...'}
              </div>

              {firefoxIntegration?.linux.wslAvailable && firefoxIntegration.linux.distro && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  {!firefoxIntegration.linux.installed && (
                    <button
                      className="argus-btn argus-btn-primary"
                      onClick={() => {
                        const distro = firefoxIntegration.linux.distro!;
                        void argusBridge.installLinuxFirefox(distro).then((r) => {
                          setDefaultActionMsg(r.stdout || r.stderr || 'Firefox installation finished.');
                          onRefreshSystem?.();
                        });
                      }}
                    >
                      Install Firefox in {firefoxIntegration.linux.distro}
                    </button>
                  )}
                  {firefoxIntegration.linux.installed && (
                    <button
                      className="argus-btn argus-btn-primary"
                      onClick={() => {
                        const distro = firefoxIntegration.linux.distro!;
                        void argusBridge.setLinuxDefaultBrowser(distro).then((r) => {
                          setDefaultActionMsg(`Linux default browser updated: ${r.stdout}`);
                          onRefreshSystem?.();
                        });
                      }}
                    >
                      Set Firefox as Linux Default (xdg-settings)
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <strong>Windows Host Firefox</strong>
              <div>Installed: {firefoxIntegration?.windows.installed ? 'Yes' : 'No'}</div>
              <div style={{ fontSize: 12, color: 'var(--argus-text-muted)' }}>
                {firefoxIntegration?.windows.guidance ?? 'Not checked yet.'}
              </div>
            </div>

            <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <strong>Detected Firefox Profiles & Permissions</strong>
              {firefoxIntegration?.profiles.length ? (
                firefoxIntegration.profiles.map((prof) => (
                  <div
                    key={`${prof.environment}-${prof.name}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 8px',
                      background: 'var(--argus-bg-input)',
                      borderRadius: 6,
                    }}
                  >
                    <div>
                      <strong>{prof.name}</strong> ({prof.environment}) {prof.isDefault ? '· Default' : ''}
                      <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>{prof.path}</div>
                    </div>
                    <button
                      className="argus-btn"
                      onClick={() =>
                        void argusBridge
                          .launchArgusFirefox(
                            prof.environment === 'linux' ? 'linux-wslg' : 'windows-host',
                            undefined,
                            prof.name
                          )
                          .then(setDefaultActionMsg)
                          .catch((e: unknown) => setDefaultActionMsg(e instanceof Error ? e.message : String(e)))
                      }
                    >
                      Launch Profile
                    </button>
                  </div>
                ))
              ) : (
                <div style={{ fontSize: 12, color: 'var(--argus-text-muted)' }}>
                  No Firefox profiles detected yet (profiles appear after Firefox is installed and initialized).
                </div>
              )}
              <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)' }}>
                Permissions Policy: TLS certificate validation is strictly enforced; websites never receive shell or host filesystem access.
              </div>
            </div>

            {defaultActionMsg && (
              <div className="argus-card" style={{ color: '#fbbf24', fontSize: 12 }}>
                {defaultActionMsg}
              </div>
            )}
          </div>
        )}

        {tab === 'linux' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 style={{ margin: 0 }}>Linux & Browser Integration</h3>
            <div className="argus-card">
              <div>WSL2 Installed: {wslStatus?.wslInstalled ? 'Yes' : 'No'}</div>
              <div>Ubuntu Installed: {wslStatus?.ubuntuInstalled ? 'Yes' : 'No'}</div>
              <div>Default Distro: {wslStatus?.defaultDistro ?? 'None'}</div>
            </div>
          </div>
        )}

        {tab === 'about' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 style={{ margin: 0 }}>About ARGUS Operating System</h3>
            <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div><strong>Product:</strong> ARGUS Operating System (ARGUS OS)</div>
              <div><strong>Developer:</strong> Alwin Madhu (Jeen)</div>
              <div><strong>Tagline:</strong> Knowledge Before Action.</div>
              <div><strong>Version:</strong> 0.1.0 (Sprint 1 — Audited Upgrade)</div>
              <div><strong>Runtime Backend:</strong> {argusBridge.runtimeLabel()}</div>
              <div>
                <strong>Host System:</strong>{' '}
                {hostMetrics ? `${hostMetrics.hostname} (${hostMetrics.osName} ${hostMetrics.osVersion})` : 'Windows'}
              </div>
              <div style={{ marginTop: 6, color: 'var(--argus-text-muted)', fontSize: 12 }}>
                ARGUS OS — Knowledge Before Action.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
