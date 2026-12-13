import { PanelLeft, PanelRight } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import type { SnapMode, WindowInstance } from '../types/argus';
import { AppIcon } from './AppIcon';

interface WindowFrameProps {
  win: WindowInstance;
  iconName: string;
  focused: boolean;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onSnap: (id: string, snap: SnapMode) => void;
  onSnapPreview: (snap: SnapMode) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number) => void;
  children: ReactNode;
}

export function WindowFrame({
  win,
  iconName,
  focused,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onSnap,
  onSnapPreview,
  onMove,
  onResize,
  children,
}: WindowFrameProps) {
  const dragOrigin = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeOrigin = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);

  if (win.minimized) {
    return null;
  }

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(win.windowId);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.maximized || win.snap === 'left' || win.snap === 'right' ? 40 : win.x;
    const origY = win.maximized || win.snap === 'left' || win.snap === 'right' ? 20 : win.y;
    if (win.maximized || (win.snap && win.snap !== 'none')) {
      onSnap(win.windowId, 'none');
    }
    dragOrigin.current = { startX, startY, origX, origY };

    const onMoveEvt = (mv: PointerEvent) => {
      if (!dragOrigin.current) return;
      const dx = mv.clientX - dragOrigin.current.startX;
      const dy = mv.clientY - dragOrigin.current.startY;
      onMove(win.windowId, Math.max(0, dragOrigin.current.origX + dx), Math.max(0, dragOrigin.current.origY + dy));

      if (mv.clientX <= 75) {
        onSnapPreview('left');
      } else if (mv.clientX >= window.innerWidth - 28) {
        onSnapPreview('right');
      } else {
        onSnapPreview('none');
      }
    };

    const onUp = (up: PointerEvent) => {
      dragOrigin.current = null;
      window.removeEventListener('pointermove', onMoveEvt);
      window.removeEventListener('pointerup', onUp);
      onSnapPreview('none');
      if (up.clientX <= 75) {
        onSnap(win.windowId, 'left');
      } else if (up.clientX >= window.innerWidth - 28) {
        onSnap(win.windowId, 'right');
      }
    };

    window.addEventListener('pointermove', onMoveEvt);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (e: React.PointerEvent) => {
    if (win.maximized) return;
    e.stopPropagation();
    onFocus(win.windowId);
    if (win.snap && win.snap !== 'none') {
      onSnap(win.windowId, 'none');
    }
    resizeOrigin.current = { startX: e.clientX, startY: e.clientY, origW: win.width, origH: win.height };
    const onMoveEvt = (mv: PointerEvent) => {
      if (!resizeOrigin.current) return;
      const dw = mv.clientX - resizeOrigin.current.startX;
      const dh = mv.clientY - resizeOrigin.current.startY;
      onResize(
        win.windowId,
        Math.max(420, resizeOrigin.current.origW + dw),
        Math.max(300, resizeOrigin.current.origH + dh)
      );
    };
    const onUp = () => {
      resizeOrigin.current = null;
      window.removeEventListener('pointermove', onMoveEvt);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMoveEvt);
    window.addEventListener('pointerup', onUp);
  };

  let style: React.CSSProperties;
  if (win.maximized) {
    style = { left: 0, top: 0, width: '100%', height: '100%', zIndex: win.zIndex, borderRadius: 0 };
  } else if (win.snap === 'left') {
    style = { left: 0, top: 0, width: '50%', height: '100%', zIndex: win.zIndex, borderRadius: 0 };
  } else if (win.snap === 'right') {
    style = { left: '50%', top: 0, width: '50%', height: '100%', zIndex: win.zIndex, borderRadius: 0 };
  } else {
    style = { left: win.x, top: win.y, width: win.width, height: win.height, zIndex: win.zIndex };
  }

  return (
    <section
      className={`argus-window ${focused ? 'focused' : ''}`}
      style={style}
      onMouseDown={() => onFocus(win.windowId)}
      aria-label={win.title}
    >
      <div className="window-titlebar" onPointerDown={startDrag} onDoubleClick={() => onToggleMaximize(win.windowId)}>
        <div className="window-title">
          <AppIcon name={iconName} size={15} />
          <span>{win.title}</span>
        </div>
        <div className="window-controls">
          <button
            className="win-snap-btn"
            aria-label={`Snap ${win.title} Left`}
            title="Snap Left (50%)"
            onClick={() => onSnap(win.windowId, win.snap === 'left' ? 'none' : 'left')}
          >
            <PanelLeft size={13} />
          </button>
          <button
            className="win-snap-btn"
            aria-label={`Snap ${win.title} Right`}
            title="Snap Right (50%)"
            onClick={() => onSnap(win.windowId, win.snap === 'right' ? 'none' : 'right')}
          >
            <PanelRight size={13} />
          </button>
          <button
            className="win-ctrl win-min"
            aria-label={`Minimize ${win.title}`}
            title="Minimize"
            onClick={() => onMinimize(win.windowId)}
          >
            −
          </button>
          <button
            className="win-ctrl win-max"
            aria-label={`${win.maximized ? 'Restore' : 'Maximize'} ${win.title}`}
            title={win.maximized ? 'Restore' : 'Maximize'}
            onClick={() => onToggleMaximize(win.windowId)}
          >
            +
          </button>
          <button
            className="win-ctrl win-close"
            aria-label={`Close ${win.title}`}
            title="Close"
            onClick={() => onClose(win.windowId)}
          >
            ×
          </button>
        </div>
      </div>
      <div className="window-body">{children}</div>
      {!win.maximized && (!win.snap || win.snap === 'none') && (
        <div className="window-resize-handle" onPointerDown={startResize} />
      )}
    </section>
  );
}
