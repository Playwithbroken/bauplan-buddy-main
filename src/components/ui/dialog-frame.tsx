import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { DialogContent, DialogFooter, DialogHeader, DialogTitle } from './dialog';
import { useDialogSafety } from './dialog-safety';
import { useDialogAccount } from '@/contexts/DialogAccountContext';
import { useDialogManager } from '@/contexts/DialogManagerContext';
import { fitDialogGeometry, parseDialogGeometry, type DialogGeometry } from '@/domain/dialogWindowGeometry';
import { dialogDraftKey } from '@/domain/dialogDraftFields';
import { Button } from './button';
import { Copy, ExternalLink, Minus, RotateCcw, Square, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type WidthVariant = 'max-w-sm' | 'max-w-xl' | 'max-w-2xl' | 'max-w-3xl' | 'max-w-4xl' | 'max-w-5xl' | 'max-w-6xl' | 'max-w-7xl' | 'max-w-[95vw]' | 'max-w-[98vw]' | 'fit-content' | 'auto';
interface DialogFrameProps {
  title: React.ReactNode; width?: WidthVariant; description?: React.ReactNode; headerActions?: React.ReactNode;
  children: React.ReactNode; footer?: React.ReactNode; fullscreen?: boolean; onFullscreenChange?: (fullscreen: boolean) => void; showFullscreenToggle?: boolean; showMinimizeToggle?: boolean;
  defaultFullscreen?: boolean; resizable?: boolean; onClose?: () => void; minWidth?: number; maxWidth?: number; minHeight?: number; maxHeight?: number;
  preventOutsideClose?: boolean; storageKey?: string; modal?: boolean; bodyClassName?: string; windowClassName?: string;
  sizeMode?: 'content' | 'manual'; autosave?: boolean; autosaveKey?: string; busy?: boolean; closeLabel?: string; tearOffRoute?: string;
}
const widths: Partial<Record<WidthVariant, number>> = { 'max-w-sm': 384, 'max-w-xl': 576, 'max-w-2xl': 672, 'max-w-3xl': 768, 'max-w-4xl': 896, 'max-w-5xl': 1024, 'max-w-6xl': 1152, 'max-w-7xl': 1280 };
const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

/** One responsive window surface; content, footer and close controls stay reachable. */
export function DialogFrame({ title, width = 'auto', description, headerActions, children, footer, fullscreen, onFullscreenChange, showFullscreenToggle = true, showMinimizeToggle = true,
  defaultFullscreen = false, resizable = true, onClose, minWidth = 420, maxWidth, minHeight = 240, maxHeight, preventOutsideClose = true,
  storageKey, modal = false, bodyClassName, windowClassName, sizeMode = 'content', autosave = true, autosaveKey, busy = false, closeLabel = 'Fenster schließen', tearOffRoute }: DialogFrameProps) {
  const id = useId();
  const { organizationId, userId } = useDialogAccount();
  const { activeDialogId } = useDialogManager();
  const { requestClose } = useDialogSafety();
  const layoutName = storageKey || (typeof title === 'string' ? title : undefined);
  const scopedLayout = dialogDraftKey(organizationId, userId, layoutName ? `layout:${layoutName}` : undefined);
  const [screen, setScreen] = useState(viewport);
  const preferredWidth = widths[width] ?? (width.includes('vw') ? screen.width : 900);
  const fit = useCallback((value: DialogGeometry) => fitDialogGeometry(value, screen, { minWidth, minHeight, maxWidth, maxHeight }), [screen, minWidth, minHeight, maxWidth, maxHeight]);
  const [geometry, setGeometry] = useState(() => fit({ width: preferredWidth, height: minHeight, x: 0, y: 0 }));
  const [manualSize, setManualSize] = useState(false);
  const [manualLayout, setManualLayout] = useState(false);
  const [mode, setMode] = useState<'normal' | 'maximized' | 'minimized'>(defaultFullscreen ? 'maximized' : 'normal');
  const [interacting, setInteracting] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [measuredBody, setMeasuredBody] = useState<HTMLDivElement | null>(null);
  const attachBody = useCallback((node: HTMLDivElement | null) => { innerRef.current = node; setMeasuredBody(node); }, []);
  const headerRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const origin = useRef<{ x: number; y: number; value: DialogGeometry; direction: string } | null>(null);
  const restoreMaximized = useRef(false);
  const minimized = mode === 'minimized';
  const maximized = !minimized && (fullscreen ?? mode === 'maximized');
  const canToggleFullscreen = showFullscreenToggle && (fullscreen === undefined || Boolean(onFullscreenChange));
  const smallScreen = screen.width < 640;

  useEffect(() => { const resize = () => setScreen(viewport()); window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize); }, []);
  useLayoutEffect(() => {
    // Never read old unscoped layout/drafts left by previous implementations.
    let saved: DialogGeometry | null = null;
    let savedManual = false;
    try { if (scopedLayout) { const raw = window.sessionStorage.getItem(scopedLayout); saved = parseDialogGeometry(raw); savedManual = raw ? JSON.parse(raw)?.manualSize === true : false; } } catch { /* storage may be unavailable */ }
    setGeometry(fit(saved ?? { width: preferredWidth, height: minHeight, x: 0, y: 0 }));
    setManualSize(savedManual); setManualLayout(Boolean(saved));
    // Scope/name changes start a distinct window; viewport changes clamp below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedLayout, layoutName]);
  useLayoutEffect(() => {
    setGeometry(current => {
      // Automatic windows regain their preferred width after a small viewport.
      // Explicit user sizing stays authoritative whenever it still fits.
      const next = fit({ ...current, width: manualSize ? current.width : preferredWidth });
      return JSON.stringify(next) === JSON.stringify(current) ? current : next;
    });
  }, [fit, manualSize, preferredWidth]);
  useEffect(() => {
    if (!scopedLayout || !manualLayout || maximized || minimized) return;
    try { window.sessionStorage.setItem(scopedLayout, JSON.stringify({ ...geometry, manualSize })); } catch { /* layout is optional, never block data saving */ }
  }, [scopedLayout, manualLayout, geometry, manualSize, maximized, minimized]);

  const measure = useCallback(() => {
    if (manualSize || sizeMode !== 'content' || maximized || minimized || !innerRef.current) return;
    const bodyHeight = Math.max(innerRef.current.scrollHeight, innerRef.current.getBoundingClientRect().height);
    const chrome = (headerRef.current?.getBoundingClientRect().height ?? 80) + (footerRef.current?.getBoundingClientRect().height ?? 0) + 32;
    setGeometry(current => { const next = fit({ ...current, height: bodyHeight + chrome }); return next.height === current.height && next.x === current.x && next.y === current.y ? current : next; });
  }, [manualSize, sizeMode, maximized, minimized, fit]);
  useLayoutEffect(() => {
    measure();
    if (!innerRef.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure); observer.observe(innerRef.current);
    if (headerRef.current) observer.observe(headerRef.current);
    if (footerRef.current) observer.observe(footerRef.current);
    return () => observer.disconnect();
  // Radix may attach portal content after the owner's initial layout effect.
  // Measuring only on prop changes leaves the first-open window at minHeight.
  }, [measure, children, footer, description, measuredBody]);

  const setMaximized = useCallback((value: boolean) => {
    setMode(value ? 'maximized' : 'normal');
    onFullscreenChange?.(value);
  }, [onFullscreenChange]);
  const toggleMaximize = useCallback(() => {
    if (canToggleFullscreen) setMaximized(!maximized);
  }, [canToggleFullscreen, maximized, setMaximized]);
  const toggleMinimize = () => {
    if (minimized) setMaximized(restoreMaximized.current);
    else { restoreMaximized.current = maximized; setMode('minimized'); }
  };
  const close = useCallback(() => { if (!busy) requestClose(onClose); }, [busy, requestClose, onClose]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (activeDialogId !== contentRef.current?.dataset.dialogId || !(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 'w') { event.preventDefault(); close(); }
      else if (event.key.toLowerCase() === 'm') { event.preventDefault(); toggleMaximize(); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [activeDialogId, close, toggleMaximize]);

  const start = (event: React.MouseEvent, direction = '') => {
    if (event.button !== 0 || smallScreen || maximized || minimized || direction && !resizable) return;
    if (!direction && (event.target as HTMLElement).closest('button, input, select, textarea, a, [role="button"], [data-dialog-drag-ignore]')) return;
    event.preventDefault(); event.stopPropagation();
    origin.current = { x: event.clientX, y: event.clientY, value: geometry, direction };
    setInteracting(true); document.body.style.userSelect = 'none';
  };
  useEffect(() => {
    if (!interacting) return;
    const move = (event: MouseEvent) => {
      const start = origin.current; if (!start) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      const value = { ...start.value };
      if (!start.direction) { value.x += dx; value.y += dy; }
      else {
        const d = start.direction;
        if (d.includes('e')) value.width += dx; if (d.includes('w')) value.width -= dx;
        if (d.includes('s')) value.height += dy; if (d.includes('n')) value.height -= dy;
        const fitted = fit(value);
        if (d.includes('e')) value.x += (fitted.width - start.value.width) / 2;
        if (d.includes('w')) value.x -= (fitted.width - start.value.width) / 2;
        if (d.includes('s')) value.y += (fitted.height - start.value.height) / 2;
        if (d.includes('n')) value.y -= (fitted.height - start.value.height) / 2;
        value.width = fitted.width; value.height = fitted.height;
      }
      setGeometry(fit(value)); setManualLayout(true);
      if (start.direction) setManualSize(true);
    };
    const finish = () => { origin.current = null; setInteracting(false); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', finish); window.addEventListener('blur', finish);
    return () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', finish); window.removeEventListener('blur', finish); document.body.style.userSelect = ''; };
  }, [fit, interacting]);
  const resetSize = () => { setManualSize(false); setManualLayout(false); setGeometry(fit({ width: preferredWidth, height: minHeight, x: 0, y: 0 })); try { if (scopedLayout) window.sessionStorage.removeItem(scopedLayout); } catch { /* optional layout */ } };

  return <DialogContent ref={contentRef} data-dialog-frame={id} hideDefaultClose preventOutsideClose={preventOutsideClose}
    aria-modal={modal ? true : undefined}
    disableMotionTransform draggable={false} resizable={false} autosave={autosave} autosaveKey={autosaveKey || (storageKey ? `${storageKey}:fields` : undefined)} modal={modal}
    className={cn('flex flex-col gap-0 overflow-hidden rounded-xl bg-card p-0 text-card-foreground shadow-xl', maximized && 'rounded-none', windowClassName)}
    onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
    style={{ transform: maximized ? 'translate(-50%, -50%)' : `translate3d(calc(-50% + ${geometry.x}px), calc(-50% + ${geometry.y}px), 0)`,
      width: maximized ? screen.width : geometry.width, height: maximized ? screen.height : minimized ? undefined : geometry.height,
      maxWidth: maximized ? screen.width : geometry.width, maxHeight: maximized ? screen.height : geometry.height,
      transition: 'none' }}>
    <DialogHeader ref={headerRef} data-dialog-drag-handle={undefined} className="shrink-0 space-y-0 border-b border-border/70 bg-muted/20 p-0 text-left cursor-default sm:p-0">
      <div data-window-titlebar data-dialog-drag-handle className={cn('flex min-h-12 min-w-0 items-center justify-between', !smallScreen && !maximized && !minimized && 'cursor-move')}
        onMouseDown={event => start(event)} onDoubleClick={event => {
          if (!smallScreen && !(event.target as HTMLElement).closest('button, input, select, textarea, a, [role="button"], [data-dialog-drag-ignore]')) toggleMaximize();
        }}>
        <div className="min-w-0 flex-1 px-4 sm:px-5">
          <DialogTitle className="truncate text-sm font-semibold leading-6 sm:text-base" title={typeof title === 'string' ? title : undefined}>{title}</DialogTitle>
        </div>
        <div role="group" aria-label="Fenstersteuerung" data-window-controls data-dialog-drag-ignore className="flex shrink-0 items-center self-stretch" onMouseDown={event => event.stopPropagation()}>
          {showMinimizeToggle && (!smallScreen || minimized) && <Button type="button" size="icon" variant="ghost" className="h-11 w-11 rounded-none text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={minimized ? 'Minimiertes Fenster wiederherstellen' : 'Fenster minimieren'} title={minimized ? 'Minimiertes Fenster wiederherstellen' : 'Fenster minimieren'} onClick={toggleMinimize}>{minimized ? <Copy aria-hidden className="h-4 w-4" /> : <Minus aria-hidden className="h-4 w-4" />}</Button>}
          {canToggleFullscreen && !smallScreen && <Button type="button" size="icon" variant="ghost" className="h-11 w-11 rounded-none text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={maximized ? 'Fenster wiederherstellen' : 'Fenster maximieren'} title={maximized ? 'Fenster wiederherstellen' : 'Fenster maximieren'} onClick={toggleMaximize}>{maximized ? <Copy aria-hidden className="h-4 w-4" /> : <Square aria-hidden className="h-3.5 w-3.5" />}</Button>}
          <Button type="button" size="icon" variant="ghost" className="h-11 w-11 rounded-none text-muted-foreground hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-inset" disabled={busy} aria-label={closeLabel} title={closeLabel} onClick={close}><X aria-hidden className="h-4 w-4" /></Button>
        </div>
      </div>
      {!minimized && description && <div className="px-4 pb-3 text-sm leading-relaxed text-muted-foreground sm:px-5">{description}</div>}
      {!minimized && (headerActions || manualSize && !maximized || tearOffRoute && window.desktop?.openTearOff) && <div data-window-toolbar data-dialog-drag-ignore className="flex min-w-0 flex-wrap items-center gap-2 border-t border-border/50 bg-background/50 px-4 py-2 sm:px-5">
        {headerActions && <div className="min-w-0 flex-1 overflow-x-auto">{headerActions}</div>}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {tearOffRoute && window.desktop?.openTearOff && <Button type="button" size="icon" variant="ghost" className="h-11 w-11" disabled={busy} aria-label="Als eigenes Programmfenster öffnen" title="Als eigenes Programmfenster öffnen" onClick={() => {
            // Only explicitly mapped screens may detach. A generic route never
            // carries a form's state; keep the original window and inputs intact.
            void window.desktop?.openTearOff(tearOffRoute, typeof title === 'string' ? title : 'Fenster', geometry.width, geometry.height).then(result => {
              if (!result.ok) window.alert('Das eigene Programmfenster konnte nicht geöffnet werden. Das ursprüngliche Fenster bleibt offen.');
            }).catch(() => window.alert('Das eigene Programmfenster konnte nicht geöffnet werden.'));
          }}><ExternalLink className="h-4 w-4" /></Button>}
          {manualSize && !maximized && <Button type="button" size="icon" variant="ghost" className="h-11 w-11" aria-label="Größe an Inhalt anpassen" title="Größe an Inhalt anpassen" onClick={resetSize}><RotateCcw aria-hidden className="h-4 w-4" /></Button>}
        </div>
      </div>}
    </DialogHeader>
    {/* Keep forms mounted when minimized: local state, files and signatures must not disappear. */}
    <div data-dialog-body hidden={minimized} className={cn('dialog-body min-h-0 flex-1 overflow-auto overscroll-contain px-4 py-4 dialog-sm:px-6', bodyClassName, minimized && 'hidden')}><div ref={attachBody} className="dialog-container min-w-0">{children}</div></div>
    {footer && <DialogFooter ref={footerRef} hidden={minimized} className={cn('shrink-0 gap-2 px-4 pt-4 dialog-sm:px-6', minimized && 'hidden')}>{footer}</DialogFooter>}
    {resizable && !smallScreen && !maximized && !minimized && <>
      {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(direction => <div key={direction} data-resize-direction={direction} aria-hidden onMouseDown={event => start(event, direction)} className={cn('absolute z-20',
        direction === 'n' && 'left-5 right-5 top-0 h-1.5 cursor-ns-resize', direction === 's' && 'bottom-0 left-5 right-5 h-1.5 cursor-ns-resize',
        direction === 'e' && 'bottom-5 right-0 top-5 w-1.5 cursor-ew-resize', direction === 'w' && 'bottom-5 left-0 top-5 w-1.5 cursor-ew-resize',
        direction.length === 2 && 'h-4 w-4', direction === 'ne' && 'right-0 top-0 cursor-nesw-resize', direction === 'nw' && 'left-0 top-0 cursor-nwse-resize',
        direction === 'se' && 'bottom-0 right-0 cursor-nwse-resize', direction === 'sw' && 'bottom-0 left-0 cursor-nesw-resize')} />)}
    </>}
  </DialogContent>;
}
export default DialogFrame;
