import { getAppDefinition } from '../app/appCatalog';
import type { WindowInstance } from '../types/argus';
import { AppIcon } from './AppIcon';

interface AppSwitcherModalProps {
  windows: WindowInstance[];
  selectedIndex: number;
  onSelect: (windowId: string) => void;
  onClose: () => void;
}

export function AppSwitcherModal({ windows, selectedIndex, onSelect, onClose }: AppSwitcherModalProps) {
  if (windows.length === 0) return null;

  return (
    <div className="launcher-backdrop" onClick={onClose} style={{ paddingTop: 140 }}>
      <div
        className="launcher-card"
        style={{ width: 'auto', minWidth: 360, maxWidth: '88vw' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Window Switcher"
      >
        <div style={{ fontSize: 11.5, color: 'var(--argus-text-muted)', marginBottom: 10 }}>
          ACTIVE & MINIMIZED WINDOWS (Alt+Tab / Ctrl+Alt+Tab)
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {windows.map((win, idx) => {
            const def = getAppDefinition(win.appId);
            const selected = idx === selectedIndex;
            return (
              <button
                key={win.windowId}
                className="argus-card"
                style={{
                  minWidth: 130,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  color: 'var(--argus-text)',
                  borderColor: selected ? 'var(--argus-accent)' : undefined,
                  background: selected ? 'color-mix(in srgb, var(--argus-accent) 22%, var(--argus-bg-elevated))' : undefined,
                }}
                onClick={() => {
                  onSelect(win.windowId);
                  onClose();
                }}
              >
                <AppIcon name={def.icon} size={24} />
                <div style={{ fontSize: 12, fontWeight: 600 }}>{win.title}</div>
                <div style={{ fontSize: 10.5, color: 'var(--argus-text-muted)' }}>
                  {win.minimized ? 'Minimized' : 'Open'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
