import { Bell, Calendar, Layers, LayoutGrid, Plus, SlidersHorizontal, Terminal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WindowInstance, WorkspaceItem } from '../types/argus';

interface TopBarProps {
  activeAppTitle: string;
  clock24h: boolean;
  workspaces: WorkspaceItem[];
  activeWorkspaceId: string;
  workspaceWindows: WindowInstance[];
  unreadNotifications: number;
  wslInstalled: boolean;
  onToggleLauncher: () => void;
  onSelectWorkspace: (id: string) => void;
  onAddWorkspace: () => void;
  onCloseWorkspace: (id: string) => void;
  onRestoreOrFocusWindow: (windowId: string) => void;
  onOpenWindowSwitcher: () => void;
  onToggleNotifications: () => void;
  onToggleQuickSettings: () => void;
}

export function TopBar({
  activeAppTitle,
  clock24h,
  workspaces,
  activeWorkspaceId,
  workspaceWindows,
  unreadNotifications,
  wslInstalled,
  onToggleLauncher,
  onSelectWorkspace,
  onAddWorkspace,
  onCloseWorkspace,
  onRestoreOrFocusWindow,
  onOpenWindowSwitcher,
  onToggleNotifications,
  onToggleQuickSettings,
}: TopBarProps) {
  const [now, setNow] = useState(() => new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const formattedDate = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !clock24h,
  });

  return (
    <header className="argus-topbar">
      <div className="topbar-left">
        <button className="topbar-btn" onClick={onToggleLauncher} title="Application Launcher (Ctrl+Space)">
          <LayoutGrid size={14} color="var(--argus-accent)" />
          <strong>ARGUS</strong>
        </button>
        <span style={{ opacity: 0.35 }}>|</span>
        <span style={{ fontSize: '12px', color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Terminal size={12} />
          {activeAppTitle}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 8 }}>
          {workspaces.map((ws) => (
            <span key={ws.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <button
                className={`workspace-pill ${ws.id === activeWorkspaceId ? 'active' : ''}`}
                onClick={() => onSelectWorkspace(ws.id)}
                title={`Switch to ${ws.name}`}
              >
                {ws.name}
              </button>
              {workspaces.length > 1 && (
                <button
                  className="topbar-btn"
                  style={{ padding: '1px 3px', opacity: 0.65 }}
                  title={`Close ${ws.name}`}
                  onClick={() => onCloseWorkspace(ws.id)}
                >
                  <X size={10} />
                </button>
              )}
            </span>
          ))}
          <button className="topbar-btn" onClick={onAddWorkspace} title="Create Workspace" style={{ padding: '2px 5px' }}>
            <Plus size={12} />
          </button>
        </div>

        {workspaceWindows.some((w) => w.minimized) && (
          <div style={{ display: 'flex', gap: 4, marginLeft: 6 }}>
            {workspaceWindows
              .filter((w) => w.minimized)
              .map((w) => (
                <button
                  key={w.windowId}
                  className="workspace-pill"
                  title={`Restore ${w.title}`}
                  onClick={() => onRestoreOrFocusWindow(w.windowId)}
                >
                  _ {w.title}
                </button>
              ))}
          </div>
        )}
      </div>

      <div style={{ position: 'relative' }}>
        <button className="topbar-btn" onClick={() => setCalendarOpen((v) => !v)}>
          <Calendar size={13} />
          <span>
            {formattedDate}, {formattedTime}
          </span>
        </button>
        {calendarOpen && (
          <div
            className="argus-popover"
            style={{ left: '50%', right: 'auto', transform: 'translateX(-50%)', width: 260 }}
          >
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              {now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </div>
            <div style={{ color: 'var(--argus-text-muted)', fontSize: 12 }}>
              Local System Time ({clock24h ? '24-hour' : '12-hour'} format)
            </div>
          </div>
        )}
      </div>

      <div className="topbar-right">
        {workspaceWindows.length > 0 && (
          <button className="topbar-btn" onClick={onOpenWindowSwitcher} title="Switch Windows (Alt+Tab)">
            <Layers size={13} />
            <span>{workspaceWindows.length}</span>
          </button>
        )}
        <span
          style={{
            fontSize: 11,
            padding: '2px 8px',
            borderRadius: 999,
            background: wslInstalled ? 'rgba(16,185,129,0.18)' : 'rgba(245,158,11,0.18)',
            color: wslInstalled ? '#34d399' : '#fbbf24',
          }}
        >
          {wslInstalled ? 'WSL2 Ready' : 'WSL2 Setup Needed'}
        </span>
        <button className="topbar-btn" onClick={onToggleNotifications} title="Notifications">
          <Bell size={14} />
          {unreadNotifications > 0 && (
            <span style={{ background: 'var(--argus-accent)', borderRadius: 99, padding: '0 5px', fontSize: 10 }}>
              {unreadNotifications}
            </span>
          )}
        </button>
        <button className="topbar-btn" onClick={onToggleQuickSettings} title="Quick Settings">
          <SlidersHorizontal size={14} />
        </button>
      </div>
    </header>
  );
}
