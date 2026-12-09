import { useRef, type ReactNode } from 'react';
import type { WindowInstance } from '../types/argus';
import { AppIcon } from './AppIcon';

interface WindowFrameProps {
  win: WindowInstance;
  iconName: string;
  focused: boolean;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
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
    if (win.maximized || (e.target as HTMLElement).closest('button')) return;
    onFocus(win.windowId);
    dragOrigin.current = { startX: e.clientX, startY: e.clientY, origX: win.x, origY: win.y };
    const onMoveEvt = (mv: PointerEvent) => {
      if (!dragOrigin.current) return;
      const dx = mv.clientX - dragOrigin.current.startX;
      const dy = mv.clientY - dragOrigin.current.startY;
      onMove(win.windowId, Math.max(0, dragOrigin.current.origX + dx), Math.max(0, dragOrigin.current.origY + dy));
    };
    const onUp = () => {
      dragOrigin.current = null;
      window.removeEventListener('pointermove', onMoveEvt);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMoveEvt);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (e: React.PointerEvent) => {
    if (win.maximized) return;
    e.stopPropagation();
    onFocus(win.windowId);
    resizeOrigin.current = { startX: e.clientX, startY: e.clientY, origW: win.width, origH: win.height };
    const onMoveEvt = (mv: PointerEvent) => {
      if (!resizeOrigin.current) return;
      const dw = mv.clientX - resizeOrigin.current.startX;
      const dh = mv.clientY - resizeOrigin.current.startY;
      onResize(win.windowId, Math.max(420, resizeOrigin.current.origW + dw), Math.max(300, resizeOrigin.current.origH + dh));
    };
    const onUp = () => {
      resizeOrigin.current = null;
      window.removeEventListener('pointermove', onMoveEvt);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMoveEvt);
    window.addEventListener('pointerup', onUp);
  };

  const style = win.maximized
    ? { left: 0, top: 0, width: '100%', height: '100%', zIndex: win.zIndex, borderRadius: 0 }
    : { left: win.x, top: win.y, width: win.width, height: win.height, zIndex: win.zIndex };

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
          <button className="win-ctrl win-min" title="Minimize" onClick={() => onMinimize(win.windowId)} />
          <button
            className="win-ctrl win-max"
            title={win.maximized ? 'Restore' : 'Maximize'}
            onClick={() => onToggleMaximize(win.windowId)}
          />
          <button className="win-ctrl win-close" title="Close" onClick={() => onClose(win.windowId)} />
        </div>
      </div>
      <div className="window-body">{children}</div>
      {!win.maximized && <div className="window-resize-handle" onPointerDown={startResize} />}
    </section>
  );
}
