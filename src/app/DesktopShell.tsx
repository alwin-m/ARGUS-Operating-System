import { useCallback, useEffect, useState } from 'react';
import { BrowserApp } from '../apps/BrowserApp';
import { FileExplorerApp } from '../apps/FileExplorerApp';
import { LinuxManagerApp } from '../apps/LinuxManagerApp';
import { SettingsApp } from '../apps/SettingsApp';
import { SystemMonitorApp } from '../apps/SystemMonitorApp';
import { TerminalApp } from '../apps/TerminalApp';
import { DesktopSurface } from '../components/DesktopSurface';
import { Dock } from '../components/Dock';
import { LauncherModal } from '../components/LauncherModal';
import { NotificationCenter } from '../components/NotificationCenter';
import { QuickSettings } from '../components/QuickSettings';
import { TopBar } from '../components/TopBar';
import { WindowFrame } from '../components/WindowFrame';
import { argusBridge } from '../services/bridge';
import type {
  AppId,
  ArgusPreferences,
  ArgusStateSnapshot,
  DesktopShortcut,
  FirefoxStatus,
  HostMetrics,
  NotificationItem,
  WindowInstance,
  WslEnvironmentStatus,
} from '../types/argus';
import { getAppDefinition } from './appCatalog';

const FALLBACK_PREFS: ArgusPreferences = {
  theme: 'argus-dark',
  accentColor: '#3b82f6',
  wallpaperId: 'cosmos-nebula',
  wallpaperMode: 'fill',
  wallpaperCustomPath: null,
  dockPosition: 'left',
  dockSize: 52,
  dockAutohide: false,
  iconSize: 'medium',
  clock24h: true,
  fontSize: 13,
  defaultBrowser: 'integrated',
  searchEngine: 'duckduckgo',
  homepage: 'https://duckduckgo.com',
  activeWorkspaceId: 'ws-1',
};

export function DesktopShell() {
  const [bootStage, setBootStage] = useState<{ ready: boolean; progress: number; message: string }>({
    ready: false,
    progress: 15,
    message: 'Loading user preferences and workspace state...',
  });

  const [state, setState] = useState<ArgusStateSnapshot>({
    preferences: FALLBACK_PREFS,
    shortcuts: [],
    pinnedApps: ['files', 'terminal', 'browser', 'linux-manager', 'system-monitor', 'settings'],
    workspaces: [{ id: 'ws-1', name: 'Workspace 1', sortOrder: 0 }],
    notifications: [],
    bookmarks: [],
  });

  const [hostMetrics, setHostMetrics] = useState<HostMetrics | null>(null);
  const [wslStatus, setWslStatus] = useState<WslEnvironmentStatus | null>(null);
  const [wslChecking, setWslChecking] = useState(false);
  const [firefoxStatus, setFirefoxStatus] = useState<FirefoxStatus | null>(null);

  const [windows, setWindows] = useState<WindowInstance[]>([]);
  const [topZ, setTopZ] = useState(10);
  const [activeWindowId, setActiveWindowId] = useState<string | null>(null);

  const [launcherOpen, setLauncherOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const pushNotification = useCallback((title: string, body: string, level: NotificationItem['level'] = 'info') => {
    setState((prev) => ({
      ...prev,
      notifications: [
        {
          id: `nt-${Date.now()}`,
          title,
          body,
          level,
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
    }));
  }, []);

  const refreshLinuxAndHost = useCallback(async () => {
    setWslChecking(true);
    try {
      const [metrics, wsl, ff] = await Promise.all([
        argusBridge.getHostMetrics(),
        argusBridge.checkWslEnvironment(),
        argusBridge.getFirefoxStatus(),
      ]);
      setHostMetrics(metrics);
      setWslStatus(wsl);
      setFirefoxStatus(ff);
    } finally {
      setWslChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        setBootStage({ ready: false, progress: 35, message: 'Restoring SQLite desktop workspace...' });
        const snap = await argusBridge.getState();
        if (!active) return;
        setState(snap);

        setBootStage({ ready: false, progress: 70, message: 'Detecting Windows host, WSL2 & Firefox...' });
        await refreshLinuxAndHost();
        if (!active) return;
        setBootStage({ ready: true, progress: 100, message: 'Ready' });
      } catch (err: unknown) {
        if (!active) return;
        pushNotification(
          'Startup Warning',
          err instanceof Error ? err.message : 'Failed loading initial backend state',
          'warning'
        );
        setBootStage({ ready: true, progress: 100, message: 'Ready with fallback state' });
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [pushNotification, refreshLinuxAndHost]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.preferences.theme);
    document.documentElement.style.setProperty('--argus-accent', state.preferences.accentColor);
    document.documentElement.style.setProperty('--argus-font-size', `${state.preferences.fontSize}px`);
  }, [state.preferences]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        setLauncherOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setLauncherOpen(false);
        setQuickSettingsOpen(false);
        setNotificationsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updatePreferences = (next: ArgusPreferences) => {
    setState((prev) => ({ ...prev, preferences: next }));
    void argusBridge.savePreferences(next);
  };

  const launchApp = (appId: AppId, initialData?: Record<string, string>) => {
    const def = getAppDefinition(appId);
    const nextZ = topZ + 1;
    const offset = (windows.length % 6) * 26;
    const winId = `win-${appId}-${Date.now()}`;
    const newWin: WindowInstance = {
      windowId: winId,
      appId,
      title: def.name,
      workspaceId: state.preferences.activeWorkspaceId,
      x: 84 + offset,
      y: 44 + offset,
      width: def.defaultSize.width,
      height: def.defaultSize.height,
      minimized: false,
      maximized: false,
      zIndex: nextZ,
      initialData,
    };
    setTopZ(nextZ);
    setWindows((prev) => [...prev, newWin]);
    setActiveWindowId(winId);
    setQuickSettingsOpen(false);
    setNotificationsOpen(false);
  };

  const focusWindow = (winId: string) => {
    const nextZ = topZ + 1;
    setTopZ(nextZ);
    setActiveWindowId(winId);
    setWindows((prev) =>
      prev.map((w) => (w.windowId === winId ? { ...w, minimized: false, zIndex: nextZ } : w))
    );
  };

  const closeWindow = (winId: string) => {
    setWindows((prev) => prev.filter((w) => w.windowId !== winId));
    if (activeWindowId === winId) setActiveWindowId(null);
  };

  const minimizeWindow = (winId: string) => {
    setWindows((prev) => prev.map((w) => (w.windowId === winId ? { ...w, minimized: true } : w)));
  };

  const toggleMaximize = (winId: string) => {
    setWindows((prev) => prev.map((w) => (w.windowId === winId ? { ...w, maximized: !w.maximized } : w)));
  };

  const moveWindow = (winId: string, x: number, y: number) => {
    setWindows((prev) => prev.map((w) => (w.windowId === winId ? { ...w, x, y } : w)));
  };

  const resizeWindow = (winId: string, width: number, height: number) => {
    setWindows((prev) => prev.map((w) => (w.windowId === winId ? { ...w, width, height } : w)));
  };

  const moveShortcut = (id: string, x: number, y: number) => {
    const next = state.shortcuts.map((s) => (s.id === id ? { ...s, x, y } : s));
    setState((prev) => ({ ...prev, shortcuts: next }));
    void argusBridge.saveShortcuts(next);
  };

  const createShortcut = (label: string, appId: AppId) => {
    const def = getAppDefinition(appId);
    const sc: DesktopShortcut = {
      id: `sc-${Date.now()}`,
      label,
      kind: 'app',
      target: appId,
      icon: def.icon,
      x: 132,
      y: 24 + (state.shortcuts.length % 5) * 92,
    };
    const next = [...state.shortcuts, sc];
    setState((prev) => ({ ...prev, shortcuts: next }));
    void argusBridge.saveShortcuts(next);
  };

  const deleteShortcut = (id: string) => {
    const next = state.shortcuts.filter((s) => s.id !== id);
    setState((prev) => ({ ...prev, shortcuts: next }));
    void argusBridge.saveShortcuts(next);
  };

  const activeWorkspaceWindows = windows.filter((w) => w.workspaceId === state.preferences.activeWorkspaceId);
  const focusedWin = activeWorkspaceWindows.find((w) => w.windowId === activeWindowId && !w.minimized);

  const renderAppContent = (win: WindowInstance) => {
    switch (win.appId) {
      case 'terminal':
        return (
          <TerminalApp
            wslStatus={wslStatus}
            initialDistro={win.initialData?.distro}
            onOpenLinuxManager={() => launchApp('linux-manager')}
          />
        );
      case 'files':
        return (
          <FileExplorerApp
            hostMetrics={hostMetrics}
            wslStatus={wslStatus}
            initialPath={win.initialData?.initialPath}
          />
        );
      case 'linux-manager':
        return (
          <LinuxManagerApp
            wslStatus={wslStatus}
            checking={wslChecking}
            onRefresh={() => void refreshLinuxAndHost()}
            onOpenTerminal={(distro) => launchApp('terminal', distro ? { distro } : undefined)}
            onNotify={(title, body) => pushNotification(title, body, 'info')}
          />
        );
      case 'browser':
        return (
          <BrowserApp
            preferences={state.preferences}
            bookmarks={state.bookmarks}
            firefoxStatus={firefoxStatus}
            initialUrl={win.initialData?.initialUrl}
          />
        );
      case 'system-monitor':
        return (
          <SystemMonitorApp
            hostMetrics={hostMetrics}
            wslStatus={wslStatus}
            onRefresh={() => void refreshLinuxAndHost()}
          />
        );
      case 'settings':
      default:
        return (
          <SettingsApp
            preferences={state.preferences}
            hostMetrics={hostMetrics}
            wslStatus={wslStatus}
            initialTab={win.initialData?.initialTab}
            onUpdatePreferences={updatePreferences}
            onResetDefaults={() => updatePreferences(FALLBACK_PREFS)}
          />
        );
    }
  };

  return (
    <div className="argus-shell">
      {!bootStage.ready && (
        <div className="argus-boot" role="status" aria-live="polite">
          <div className="argus-boot-logo">ARGUS OS</div>
          <div className="argus-boot-sub">JEEN INDUSTRIES — ONE DESKTOP. TWO ENVIRONMENTS.</div>
          <div className="argus-boot-bar">
            <div className="argus-boot-fill" style={{ width: `${bootStage.progress}%` }} />
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>{bootStage.message}</div>
        </div>
      )}

      <TopBar
        activeAppTitle={focusedWin ? focusedWin.title : 'Desktop Workspace'}
        clock24h={state.preferences.clock24h}
        workspaces={state.workspaces}
        activeWorkspaceId={state.preferences.activeWorkspaceId}
        unreadNotifications={state.notifications.filter((n) => !n.read).length}
        wslInstalled={Boolean(wslStatus?.wslInstalled)}
        onToggleLauncher={() => setLauncherOpen((v) => !v)}
        onSelectWorkspace={(wsId) => updatePreferences({ ...state.preferences, activeWorkspaceId: wsId })}
        onAddWorkspace={() => {
          const idx = state.workspaces.length + 1;
          const next = [...state.workspaces, { id: `ws-${Date.now()}`, name: `Workspace ${idx}`, sortOrder: idx }];
          setState((prev) => ({ ...prev, workspaces: next }));
          void argusBridge.saveWorkspaces(next);
        }}
        onToggleNotifications={() => {
          setNotificationsOpen((v) => !v);
          setQuickSettingsOpen(false);
        }}
        onToggleQuickSettings={() => {
          setQuickSettingsOpen((v) => !v);
          setNotificationsOpen(false);
        }}
      />

      <div className={`argus-main ${state.preferences.dockPosition === 'bottom' ? 'dock-bottom' : ''}`}>
        <Dock
          pinnedApps={state.pinnedApps}
          windows={activeWorkspaceWindows}
          activeWindowId={activeWindowId}
          dockSize={state.preferences.dockSize}
          onLaunchApp={(id) => launchApp(id)}
          onFocusOrRestoreWindow={focusWindow}
          onOpenLauncher={() => setLauncherOpen(true)}
        />

        <DesktopSurface
          preferences={state.preferences}
          shortcuts={state.shortcuts}
          onLaunchApp={launchApp}
          onMoveShortcut={moveShortcut}
          onCreateShortcut={createShortcut}
          onDeleteShortcut={deleteShortcut}
          onRefreshDesktop={() => void refreshLinuxAndHost()}
        >
          {activeWorkspaceWindows.map((win) => {
            const def = getAppDefinition(win.appId);
            return (
              <WindowFrame
                key={win.windowId}
                win={win}
                iconName={def.icon}
                focused={win.windowId === activeWindowId}
                onFocus={focusWindow}
                onClose={closeWindow}
                onMinimize={minimizeWindow}
                onToggleMaximize={toggleMaximize}
                onMove={moveWindow}
                onResize={resizeWindow}
              >
                {renderAppContent(win)}
              </WindowFrame>
            );
          })}
        </DesktopSurface>
      </div>

      {quickSettingsOpen && (
        <QuickSettings
          preferences={state.preferences}
          hostMetrics={hostMetrics}
          wslStatus={wslStatus}
          onToggleTheme={() =>
            updatePreferences({
              ...state.preferences,
              theme: state.preferences.theme === 'argus-dark' ? 'argus-light' : 'argus-dark',
            })
          }
          onOpenSettings={() => launchApp('settings')}
          onOpenLinuxManager={() => launchApp('linux-manager')}
        />
      )}

      {notificationsOpen && (
        <NotificationCenter
          notifications={state.notifications}
          onDismiss={(id) =>
            setState((prev) => ({ ...prev, notifications: prev.notifications.filter((n) => n.id !== id) }))
          }
          onClearAll={() => setState((prev) => ({ ...prev, notifications: [] }))}
          onMarkAllRead={() =>
            setState((prev) => ({
              ...prev,
              notifications: prev.notifications.map((n) => ({ ...n, read: true })),
            }))
          }
        />
      )}

      {launcherOpen && (
        <LauncherModal
          shortcuts={state.shortcuts}
          pinnedApps={state.pinnedApps}
          onLaunchApp={(id) => launchApp(id)}
          onClose={() => setLauncherOpen(false)}
        />
      )}
    </div>
  );
}
