import { useCallback, useEffect, useState } from 'react';
import { BrowserApp } from '../apps/BrowserApp';
import { FileExplorerApp } from '../apps/FileExplorerApp';
import { LinuxManagerApp } from '../apps/LinuxManagerApp';
import { NetworkManagerApp } from '../apps/NetworkManagerApp';
import { SecurityCenterApp } from '../apps/SecurityCenterApp';
import { SettingsApp } from '../apps/SettingsApp';
import { SystemMonitorApp } from '../apps/SystemMonitorApp';
import { TerminalApp } from '../apps/TerminalApp';
import { AppSwitcherModal } from '../components/AppSwitcherModal';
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
  FirefoxIntegrationStatus,
  FirefoxStatus,
  HostMetrics,
  NotificationItem,
  SnapMode,
  WindowInstance,
  WslEnvironmentStatus,
} from '../types/argus';
import { getAppDefinition } from './appCatalog';

const FALLBACK_PREFS: ArgusPreferences = {
  theme: 'argus-dark',
  accentColor: '#9f1239',
  wallpaperId: 'argus-crimson',
  wallpaperMode: 'fill',
  wallpaperCustomPath: null,
  dockPosition: 'left',
  dockSize: 52,
  dockAutohide: false,
  iconSize: 'medium',
  clock24h: true,
  fontSize: 13,
  defaultBrowser: 'firefox',
  searchEngine: 'google',
  homepage: 'https://www.google.com',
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
    pinnedApps: [
      'files',
      'terminal',
      'browser',
      'linux-manager',
      'system-monitor',
      'security-center',
      'network-manager',
      'settings',
    ],
    workspaces: [{ id: 'ws-1', name: 'Workspace 1', sortOrder: 0 }],
    notifications: [],
    bookmarks: [],
  });

  const [hostMetrics, setHostMetrics] = useState<HostMetrics | null>(null);
  const [wslStatus, setWslStatus] = useState<WslEnvironmentStatus | null>(null);
  const [wslChecking, setWslChecking] = useState(false);
  const [firefoxStatus, setFirefoxStatus] = useState<FirefoxStatus | null>(null);
  const [firefoxIntegration, setFirefoxIntegration] = useState<FirefoxIntegrationStatus | null>(null);

  const [windows, setWindows] = useState<WindowInstance[]>([]);
  const [topZ, setTopZ] = useState(10);
  const [activeWindowId, setActiveWindowId] = useState<string | null>(null);

  const [launcherOpen, setLauncherOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherIndex, setSwitcherIndex] = useState(0);
  const [snapPreview, setSnapPreview] = useState<SnapMode>('none');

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
      const [metrics, wsl, ff, ffFull] = await Promise.all([
        argusBridge.getHostMetrics(),
        argusBridge.checkWslEnvironment(),
        argusBridge.getFirefoxStatus(),
        argusBridge.getFirefoxIntegrationStatus().catch(() => null),
      ]);
      setHostMetrics(metrics);
      setWslStatus(wsl);
      setFirefoxStatus(ff);
      setFirefoxIntegration(ffFull);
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

  const launchApp = useCallback((appId: AppId, initialData?: Record<string, string>) => {
    // Route external URLs directly to Mozilla Firefox when configured as default and installed.
    if (
      appId === 'browser' &&
      initialData?.initialUrl &&
      state.preferences.defaultBrowser !== 'integrated'
    ) {
      const target = state.preferences.defaultBrowser === 'firefox-windows' ? 'windows-host' : 'auto';
      const canLaunch =
        target === 'windows-host'
          ? Boolean(firefoxIntegration?.windows.installed || firefoxStatus?.installed)
          : Boolean(
              (firefoxIntegration?.linux.installed && firefoxIntegration.linux.wslgReady) ||
                firefoxIntegration?.windows.installed ||
                firefoxStatus?.installed
            );
      if (canLaunch) {
        void argusBridge
          .launchArgusFirefox(target, initialData.initialUrl)
          .then((msg) => pushNotification('Firefox Launched', msg, 'success'))
          .catch((err: unknown) =>
            pushNotification('Firefox Launch Error', err instanceof Error ? err.message : String(err), 'error')
          );
        return;
      }
    }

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
  }, [firefoxIntegration, firefoxStatus, pushNotification, state.preferences.activeWorkspaceId, state.preferences.defaultBrowser, topZ, windows.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        setLauncherOpen((v) => !v);
      } else if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        launchApp('browser');
      } else if ((e.altKey || (e.ctrlKey && e.altKey)) && e.key === 'Tab') {
        e.preventDefault();
        setSwitcherOpen(true);
        setSwitcherIndex((prev) => prev + 1);
      } else if (e.key === 'Escape') {
        setLauncherOpen(false);
        setQuickSettingsOpen(false);
        setNotificationsOpen(false);
        setSwitcherOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [launchApp]);

  const updatePreferences = (next: ArgusPreferences) => {
    setState((prev) => ({ ...prev, preferences: next }));
    void argusBridge.savePreferences(next);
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
    setWindows((prev) =>
      prev.map((w) => (w.windowId === winId ? { ...w, maximized: !w.maximized, snap: 'none' } : w))
    );
  };

  const snapWindow = (winId: string, snap: SnapMode) => {
    setWindows((prev) =>
      prev.map((w) =>
        w.windowId === winId
          ? { ...w, snap, maximized: false, minimized: false }
          : w
      )
    );
  };

  const closeWorkspace = (wsId: string) => {
    if (state.workspaces.length <= 1) return;
    const remaining = state.workspaces.filter((ws) => ws.id !== wsId);
    const nextActive =
      state.preferences.activeWorkspaceId === wsId ? remaining[0].id : state.preferences.activeWorkspaceId;
    setState((prev) => ({
      ...prev,
      workspaces: remaining,
      preferences: { ...prev.preferences, activeWorkspaceId: nextActive },
    }));
    setWindows((prev) => prev.map((w) => (w.workspaceId === wsId ? { ...w, workspaceId: nextActive } : w)));
    void argusBridge.saveWorkspaces(remaining);
    void argusBridge.savePreferences({ ...state.preferences, activeWorkspaceId: nextActive });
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
            firefoxIntegration={firefoxIntegration}
            initialUrl={win.initialData?.initialUrl}
            onRefreshFirefox={() => void refreshLinuxAndHost()}
            onOpenDefaultApps={() => launchApp('settings', { initialTab: 'default-apps' })}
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
      case 'security-center':
        return <SecurityCenterApp wslStatus={wslStatus} firefoxStatus={firefoxStatus} />;
      case 'network-manager':
        return <NetworkManagerApp />;
      case 'settings':
      default:
        return (
          <SettingsApp
            preferences={state.preferences}
            hostMetrics={hostMetrics}
            wslStatus={wslStatus}
            firefoxIntegration={firefoxIntegration}
            initialTab={win.initialData?.initialTab}
            onUpdatePreferences={updatePreferences}
            onResetDefaults={() => updatePreferences(FALLBACK_PREFS)}
            onRefreshSystem={() => void refreshLinuxAndHost()}
          />
        );
    }
  };

  return (
    <div className="argus-shell">
      {!bootStage.ready && (
        <div className="argus-boot" role="status" aria-live="polite">
          <div className="argus-boot-logo">ARGUS OS</div>
          <div className="argus-boot-sub">ALWIN MADHU (JEEN) — KNOWLEDGE BEFORE ACTION.</div>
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
        workspaceWindows={activeWorkspaceWindows}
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
        onCloseWorkspace={closeWorkspace}
        onRestoreOrFocusWindow={focusWindow}
        onOpenWindowSwitcher={() => {
          setSwitcherIndex(0);
          setSwitcherOpen((v) => !v);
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
          {snapPreview !== 'none' && (
            <div
              className="snap-preview"
              style={
                snapPreview === 'left'
                  ? { left: 6, width: 'calc(50% - 10px)' }
                  : { left: 'calc(50% + 4px)', width: 'calc(50% - 10px)' }
              }
            />
          )}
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
                onSnap={snapWindow}
                onSnapPreview={setSnapPreview}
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

      {switcherOpen && (
        <AppSwitcherModal
          windows={activeWorkspaceWindows}
          selectedIndex={
            activeWorkspaceWindows.length > 0 ? switcherIndex % activeWorkspaceWindows.length : 0
          }
          onSelect={(winId) => focusWindow(winId)}
          onClose={() => setSwitcherOpen(false)}
        />
      )}
    </div>
  );
}
