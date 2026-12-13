import { Image, Info, Monitor, Palette, RotateCcw, Server } from 'lucide-react';
import { useState } from 'react';
import { BUILTIN_WALLPAPERS } from '../app/appCatalog';
import { argusBridge } from '../services/bridge';
import type { ArgusPreferences, HostMetrics, WslEnvironmentStatus } from '../types/argus';

interface SettingsAppProps {
  preferences: ArgusPreferences;
  hostMetrics: HostMetrics | null;
  wslStatus: WslEnvironmentStatus | null;
  initialTab?: string;
  onUpdatePreferences: (next: ArgusPreferences) => void;
  onResetDefaults: () => void;
}

export function SettingsApp({
  preferences,
  hostMetrics,
  wslStatus,
  initialTab,
  onUpdatePreferences,
  onResetDefaults,
}: SettingsAppProps) {
  const [tab, setTab] = useState(initialTab ?? 'personalization');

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
