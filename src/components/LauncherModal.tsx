import { Search } from 'lucide-react';
import { useState } from 'react';
import { APP_CATALOG } from '../app/appCatalog';
import type { AppId, DesktopShortcut } from '../types/argus';
import { AppIcon } from './AppIcon';

interface LauncherModalProps {
  shortcuts: DesktopShortcut[];
  pinnedApps: string[];
  onLaunchApp: (appId: AppId) => void;
  onClose: () => void;
}

export function LauncherModal({ shortcuts, pinnedApps, onLaunchApp, onClose }: LauncherModalProps) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const apps = APP_CATALOG.filter(
    (a) =>
      !q ||
      a.name.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q)
  );

  const matchingShortcuts = shortcuts.filter((s) => q && s.label.toLowerCase().includes(q));

  return (
    <div className="launcher-backdrop" onClick={onClose}>
      <div className="launcher-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="ARGUS Launcher">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <Search size={18} color="var(--argus-text-muted)" />
          <input
            autoFocus
            className="argus-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && apps.length > 0) {
                onLaunchApp(apps[0].id);
                onClose();
              }
            }}
            placeholder="Search ARGUS applications, Linux tools, settings, and shortcuts..."
          />
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)', marginBottom: 8 }}>
          APPLICATIONS ({apps.length})
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 10 }}>
          {apps.map((app) => (
            <button
              key={app.id}
              className="argus-card"
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                color: 'var(--argus-text)',
              }}
              onClick={() => {
                onLaunchApp(app.id);
                onClose();
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 9,
                  background: 'rgba(59,130,246,0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AppIcon name={app.icon} size={19} />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>
                  {app.name} {pinnedApps.includes(app.id) ? '★' : ''}
                </div>
                <div style={{ fontSize: 11, color: 'var(--argus-text-muted)' }}>{app.category}</div>
              </div>
            </button>
          ))}
        </div>

        {matchingShortcuts.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)', marginBottom: 6 }}>
              DESKTOP SHORTCUTS
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {matchingShortcuts.map((sc) => (
                <button
                  key={sc.id}
                  className="argus-btn"
                  onClick={() => {
                    if (sc.kind === 'app') onLaunchApp(sc.target as AppId);
                    onClose();
                  }}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
