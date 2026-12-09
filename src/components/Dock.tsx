import { LayoutGrid } from 'lucide-react';
import { getAppDefinition } from '../app/appCatalog';
import type { AppId, WindowInstance } from '../types/argus';
import { AppIcon } from './AppIcon';

interface DockProps {
  pinnedApps: string[];
  windows: WindowInstance[];
  activeWindowId: string | null;
  dockSize: number;
  onLaunchApp: (appId: AppId) => void;
  onFocusOrRestoreWindow: (windowId: string) => void;
  onOpenLauncher: () => void;
}

export function Dock({
  pinnedApps,
  windows,
  activeWindowId,
  dockSize,
  onLaunchApp,
  onFocusOrRestoreWindow,
  onOpenLauncher,
}: DockProps) {
  const dockIds = Array.from(new Set([...pinnedApps, ...windows.map((w) => w.appId)])) as AppId[];

  return (
    <aside className="argus-dock" style={{ minWidth: dockSize + 14 }}>
      {dockIds.map((appId) => {
        const def = getAppDefinition(appId);
        const appWindows = windows.filter((w) => w.appId === appId);
        const isRunning = appWindows.length > 0;
        const isActive = appWindows.some((w) => w.windowId === activeWindowId && !w.minimized);

        return (
          <button
            key={appId}
            className={`dock-item ${isActive ? 'active' : ''}`}
            style={{ width: dockSize - 8, height: dockSize - 8 }}
            title={`${def.name}${isRunning ? ' (Running)' : ''}`}
            onClick={() => {
              if (appWindows.length > 0) {
                onFocusOrRestoreWindow(appWindows[appWindows.length - 1].windowId);
              } else {
                onLaunchApp(appId);
              }
            }}
          >
            {isRunning && <span className="dock-dot" />}
            <AppIcon name={def.icon} size={Math.max(18, Math.round(dockSize * 0.4))} />
          </button>
        );
      })}

      <div style={{ flex: 1 }} />

      <button
        className="dock-item"
        style={{ width: dockSize - 8, height: dockSize - 8 }}
        title="Show All Applications"
        onClick={onOpenLauncher}
      >
        <LayoutGrid size={20} />
      </button>
    </aside>
  );
}
