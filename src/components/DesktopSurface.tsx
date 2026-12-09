import { FolderOpen, Image, Plus, RefreshCw, Settings, Terminal, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BUILTIN_WALLPAPERS } from '../app/appCatalog';
import type { AppId, ArgusPreferences, DesktopShortcut } from '../types/argus';
import { AppIcon } from './AppIcon';

interface DesktopSurfaceProps {
  preferences: ArgusPreferences;
  shortcuts: DesktopShortcut[];
  onLaunchApp: (appId: AppId, initialData?: Record<string, string>) => void;
  onMoveShortcut: (id: string, x: number, y: number) => void;
  onCreateShortcut: (label: string, appId: AppId) => void;
  onDeleteShortcut: (id: string) => void;
  onRefreshDesktop: () => void;
  children: ReactNode;
}

export function DesktopSurface({
  preferences,
  shortcuts,
  onLaunchApp,
  onMoveShortcut,
  onCreateShortcut,
  onDeleteShortcut,
  onRefreshDesktop,
  children,
}: DesktopSurfaceProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  const builtIn = BUILTIN_WALLPAPERS.find((w) => w.id === preferences.wallpaperId) ?? BUILTIN_WALLPAPERS[0];

  const wallpaperStyle: React.CSSProperties = preferences.wallpaperCustomPath
    ? {
        backgroundImage: `url("${preferences.wallpaperCustomPath}")`,
        backgroundSize:
          preferences.wallpaperMode === 'fill'
            ? 'cover'
            : preferences.wallpaperMode === 'fit'
              ? 'contain'
              : preferences.wallpaperMode === 'stretch'
                ? '100% 100%'
                : preferences.wallpaperMode === 'tile'
                  ? 'auto'
                  : 'auto',
        backgroundRepeat: preferences.wallpaperMode === 'tile' ? 'repeat' : 'no-repeat',
        backgroundPosition: 'center',
      }
    : { background: builtIn.cssBackground };

  const iconScale = preferences.iconSize === 'small' ? 24 : preferences.iconSize === 'large' ? 36 : 28;

  return (
    <main
      className="desktop-surface"
      style={wallpaperStyle}
      onClick={() => {
        setSelectedId(null);
        setContextMenu(null);
      }}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest('.argus-window')) return;
        e.preventDefault();
        setContextMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      {shortcuts.map((sc) => (
        <div
          key={sc.id}
          className={`desktop-icon ${selectedId === sc.id ? 'selected' : ''}`}
          style={{ left: sc.x, top: sc.y }}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedId(sc.id);
            setContextMenu(null);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (sc.kind === 'app') {
              onLaunchApp(sc.target as AppId);
            } else if (sc.kind === 'folder') {
              onLaunchApp('files', { initialPath: sc.target });
            } else if (sc.kind === 'url') {
              onLaunchApp('browser', { initialUrl: sc.target });
            }
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const startX = e.clientX;
            const startY = e.clientY;
            const origX = sc.x;
            const origY = sc.y;
            let moved = false;
            const onMove = (mv: PointerEvent) => {
              const dx = mv.clientX - startX;
              const dy = mv.clientY - startY;
              if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                moved = true;
                onMoveShortcut(sc.id, Math.max(8, origX + dx), Math.max(8, origY + dy));
              }
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              if (moved) setSelectedId(sc.id);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          }}
        >
          <AppIcon name={sc.icon} size={iconScale} />
          <span className="desktop-icon-label">{sc.label}</span>
        </div>
      ))}

      {children}

      {contextMenu && (
        <div
          className="context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="context-item"
            onClick={() => {
              onLaunchApp('terminal');
              setContextMenu(null);
            }}
          >
            <Terminal size={14} /> Open Linux Terminal
          </button>
          <button
            className="context-item"
            onClick={() => {
              onLaunchApp('files');
              setContextMenu(null);
            }}
          >
            <FolderOpen size={14} /> Open File Explorer
          </button>
          <button
            className="context-item"
            onClick={() => {
              onCreateShortcut('System Monitor', 'system-monitor');
              setContextMenu(null);
            }}
          >
            <Plus size={14} /> Pin Monitor Shortcut
          </button>
          {selectedId && (
            <button
              className="context-item"
              onClick={() => {
                onDeleteShortcut(selectedId);
                setSelectedId(null);
                setContextMenu(null);
              }}
            >
              <Trash2 size={14} /> Remove Selected Shortcut
            </button>
          )}
          <button
            className="context-item"
            onClick={() => {
              onLaunchApp('settings', { initialTab: 'personalization' });
              setContextMenu(null);
            }}
          >
            <Image size={14} /> Change Wallpaper
          </button>
          <button
            className="context-item"
            onClick={() => {
              onLaunchApp('settings');
              setContextMenu(null);
            }}
          >
            <Settings size={14} /> System Settings
          </button>
          <button
            className="context-item"
            onClick={() => {
              onRefreshDesktop();
              setContextMenu(null);
            }}
          >
            <RefreshCw size={14} /> Refresh Desktop
          </button>
        </div>
      )}
    </main>
  );
}
