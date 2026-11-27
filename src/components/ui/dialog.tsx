import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Maximize2, Minimize2, Minus, X } from "lucide-react";
import { DialogLayerContext, useDialogManager } from "@/contexts/DialogManagerContext";
import { DialogSafetyProvider, useDialogSafety } from './dialog-safety';
import { useDialogFieldSafety } from '@/hooks/useDialogFieldSafety';
import { fitDialogGeometry } from '@/domain/dialogWindowGeometry';

import { cn } from "@/lib/utils";

const Dialog = ({
  modal = false,
  dirty,
  busy,
  confirmClose,
  onOpenChange,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Root> & {
  modal?: boolean;
  dirty?: boolean;
  busy?: boolean;
  confirmClose?: boolean;
}) => {
  const [internalOpen, setInternalOpen] = React.useState(props.defaultOpen ?? false);
  const open = props.open ?? internalOpen;
  const changeOpen = React.useCallback((next: boolean) => { if (props.open === undefined) setInternalOpen(next); onOpenChange?.(next); }, [onOpenChange, props.open]);
  return <DialogSafetyProvider open={open} dirty={dirty} busy={busy} confirmClose={confirmClose} onOpenChange={changeOpen}>
    {change => <DialogPrimitive.Root modal={modal} {...props} open={open} onOpenChange={change} />}
  </DialogSafetyProvider>;
};

// Multi-window wrapper that allows multiple dialogs to be open simultaneously
const MultiWindowDialog = Dialog;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-[100] bg-[hsl(var(--background)/0.75)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

type DialogContentPosition = { x: number; y: number };

const MIN_DIALOG_WIDTH = 320;
const MIN_DIALOG_HEIGHT = 240;
const DEFAULT_MAX_WIDTH = 1920;
const DEFAULT_MAX_HEIGHT = 1200;
const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    hideDefaultClose?: boolean;
    preventOutsideClose?: boolean;
    draggable?: boolean;
    resizable?: boolean;
    initialPosition?: DialogContentPosition;
    disableMotionTransform?: boolean;
    modal?: boolean;
    autosave?: boolean;
    autosaveKey?: string;
  }
>(
  (
    {
      className,
      children,
      hideDefaultClose,
      preventOutsideClose = true,
      draggable = true,
      resizable,
      initialPosition,
      disableMotionTransform,
      onMouseDown,
      onFocusCapture,
      onEscapeKeyDown,
      style,
      modal,
      autosave = true,
      autosaveKey,
      ...props
    },
    ref
  ) => {
    const dialogId = React.useId();
    const {
      registerDialog,
      unregisterDialog,
      focusDialog,
      getZIndex,
      activeDialogId,
    } = useDialogManager();

    const isActive = activeDialogId === dialogId;
    const [contentMounted, setContentMounted] = React.useState(false);

    React.useEffect(() => {
      if (!contentMounted) return;
      registerDialog(dialogId);
      return () => unregisterDialog(dialogId);
    }, [contentMounted, dialogId, registerDialog, unregisterDialog]);

    const zIndex = getZIndex(dialogId);

    const [position, setPosition] = React.useState<DialogContentPosition>(
      initialPosition ?? { x: 0, y: 0 }
    );
    const [dimensions, setDimensions] = React.useState<{
      width?: number;
      height?: number;
    }>({});
    const [windowState, setWindowState] = React.useState<
      "normal" | "minimized" | "maximized"
    >("normal");
    const [interactionMode, setInteractionMode] = React.useState<
      "drag" | "resize" | null
    >(null);
    const dragOriginRef = React.useRef({ screenX: 0, screenY: 0, x: 0, y: 0 });
    const resizeOriginRef = React.useRef({
      screenX: 0,
      screenY: 0,
      width: 0,
      height: 0,
      positionX: 0,
      positionY: 0,
      direction: "se",
    });
    const contentRef = React.useRef<HTMLDivElement | null>(null);
    const fieldSafety = useDialogFieldSafety(contentRef, contentMounted, autosave, autosaveKey);
    const { requestClose } = useDialogSafety();
    React.useEffect(() => {
      if (!isActive) return;
      const escape = () => {
        const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
        onEscapeKeyDown?.(event);
        if (!event.defaultPrevented) requestClose();
      };
      window.addEventListener('bauplan:close-active-dialog', escape);
      return () => window.removeEventListener('bauplan:close-active-dialog', escape);
    }, [isActive, onEscapeKeyDown, requestClose]);
    const previousWindowRef = React.useRef<{
      width?: number;
      height?: number;
      x: number;
      y: number;
    }>({
      width: undefined,
      height: undefined,
      x: 0,
      y: 0,
    });

    const setRefs = React.useCallback(
      (node: HTMLDivElement | null) => {
        contentRef.current = node;
        setContentMounted(Boolean(node));
        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      },
      [ref]
    );

    React.useEffect(() => {
      if (initialPosition) {
        setPosition(initialPosition);
      }
    }, [initialPosition]);


    const startDrag = React.useCallback(
      (event: React.MouseEvent) => {
        if (!draggable) return;
        dragOriginRef.current = {
          screenX: event.screenX,
          screenY: event.screenY,
          x: position.x,
          y: position.y,
        };
        setInteractionMode("drag");
      },
      [draggable, position]
    );

    const startResize = React.useCallback(
      (event: React.MouseEvent, direction: string) => {
        if (!resizable || !contentRef.current) return;
        const rect = contentRef.current.getBoundingClientRect();
        resizeOriginRef.current = {
          screenX: event.screenX,
          screenY: event.screenY,
          width: rect.width,
          height: rect.height,
          positionX: position.x,
          positionY: position.y,
          direction,
        };
        setDimensions({ width: rect.width, height: rect.height });
        setInteractionMode("resize");
      },
      [position, resizable]
    );

    React.useEffect(() => {
      if (!interactionMode) return;

      const handleMouseMove = (event: MouseEvent) => {
        if (interactionMode === "drag" && draggable) {
          const deltaX = event.screenX - dragOriginRef.current.screenX;
          const deltaY = event.screenY - dragOriginRef.current.screenY;
          const rect = contentRef.current?.getBoundingClientRect();
          const fitted = fitDialogGeometry({ width: rect?.width || MIN_DIALOG_WIDTH, height: rect?.height || MIN_DIALOG_HEIGHT,
            x: dragOriginRef.current.x + deltaX,
            y: dragOriginRef.current.y + deltaY,
          }, { width: window.innerWidth, height: window.innerHeight });
          setPosition({ x: fitted.x, y: fitted.y });
          return;
        }

        if (interactionMode === "resize" && resizable) {
          const {
            screenX,
            screenY,
            width,
            height,
            positionX,
            positionY,
            direction,
          } = resizeOriginRef.current;
          const deltaX = event.screenX - screenX;
          const deltaY = event.screenY - screenY;

          let nextWidth = width;
          let nextHeight = height;

          if (direction.includes("e")) nextWidth = width + deltaX;
          if (direction.includes("w")) nextWidth = width - deltaX;
          if (direction.includes("s")) nextHeight = height + deltaY;
          if (direction.includes("n")) nextHeight = height - deltaY;

          const maxWidth =
            typeof window !== "undefined"
              ? Math.max(MIN_DIALOG_WIDTH, window.innerWidth - 32)
              : DEFAULT_MAX_WIDTH;
          const maxHeight =
            typeof window !== "undefined"
              ? Math.max(MIN_DIALOG_HEIGHT, window.innerHeight - 32)
              : DEFAULT_MAX_HEIGHT;

          nextWidth = Math.max(MIN_DIALOG_WIDTH, Math.min(nextWidth, maxWidth));
          nextHeight = Math.max(
            MIN_DIALOG_HEIGHT,
            Math.min(nextHeight, maxHeight)
          );

          const widthDelta = nextWidth - width;
          const heightDelta = nextHeight - height;

          let nextX = positionX;
          let nextY = positionY;

          if (direction.includes("e")) {
            nextX = positionX + widthDelta / 2;
          } else if (direction.includes("w")) {
            nextX = positionX - widthDelta / 2;
          }

          if (direction.includes("s")) {
            nextY = positionY + heightDelta / 2;
          } else if (direction.includes("n")) {
            nextY = positionY - heightDelta / 2;
          }

          const fitted = fitDialogGeometry({ width: nextWidth, height: nextHeight, x: nextX, y: nextY }, { width: window.innerWidth, height: window.innerHeight });
          setDimensions({ width: fitted.width, height: fitted.height });
          setPosition({ x: fitted.x, y: fitted.y });
        }
      };

      const handleMouseUp = () => {
        setInteractionMode(null);
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.userSelect = "none";
      document.body.style.cursor =
        interactionMode === "drag"
          ? "move"
          : resizeOriginRef.current.direction.includes("n") ||
            resizeOriginRef.current.direction.includes("s")
          ? resizeOriginRef.current.direction.includes("e") ||
            resizeOriginRef.current.direction.includes("w")
            ? "nwse-resize"
            : "ns-resize"
          : "ew-resize";

      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
      };
    }, [interactionMode, draggable, resizable]);

    const handleContentMouseDown = React.useCallback(
      (event: React.MouseEvent<HTMLDivElement>) => {
        onMouseDown?.(event);
        if (event.defaultPrevented || !draggable) return;
        const target = event.target as HTMLElement;
        if (target.closest('button, input, textarea, select, a, [role="button"], [data-dialog-drag-ignore]')) return;
        const handle = target?.closest("[data-dialog-drag-handle]");
        const isDialogBackground = target === event.currentTarget;

        if (!handle && !isDialogBackground) return;
        event.preventDefault();
        startDrag(event);
      },
      [draggable, onMouseDown, startDrag]
    );

    const shouldDisableTransformAnimation =
      disableMotionTransform || draggable || resizable;

    const isDefaultPosition = position.x === 0 && position.y === 0;
    const isMaximized = windowState === "maximized";
    const isMinimized = windowState === "minimized";

    const transformValue = isDefaultPosition
      ? "translate(-50%, -50%)"
      : `translate3d(calc(-50% + ${position.x}px), calc(-50% + ${position.y}px), 0)`;

    const combinedStyle: React.CSSProperties = {
      ...(style ?? {}),
      // Generic enter keyframes also animate transform and otherwise override
      // the centered/manual geometry during the first frame of an opening window.
      ...(shouldDisableTransformAnimation ? { animation: 'none' } : {}),
      ...((draggable || resizable || isMaximized) && !disableMotionTransform
        ? {
            transform: isMaximized ? "translate(-50%, -50%)" : transformValue,
          }
        : {}),
      ...(isMaximized
        ? {
            width: "100vw",
            height: "100dvh",
            maxWidth: "100vw",
            maxHeight: "100dvh",
          }
        : {}),
      ...(isMinimized
        ? {
            height: "72px",
            maxHeight: "72px",
          }
        : {}),
      ...(resizable && !isMaximized && typeof dimensions.width === "number"
        ? { width: `${dimensions.width}px` }
        : {}),
      ...(resizable && !isMaximized && !isMinimized && typeof dimensions.height === "number"
        ? { height: `${dimensions.height}px` }
        : {}),
    };

    const toggleMaximize = () => {
      if (isMaximized) {
        setWindowState("normal");
        setPosition({
          x: previousWindowRef.current.x,
          y: previousWindowRef.current.y,
        });
        setDimensions({
          width: previousWindowRef.current.width,
          height: previousWindowRef.current.height,
        });
        return;
      }

      previousWindowRef.current = {
        width: dimensions.width,
        height: dimensions.height,
        x: position.x,
        y: position.y,
      };
      setWindowState("maximized");
    };

    const toggleMinimize = () => {
      setWindowState((current) =>
        current === "minimized" ? "normal" : "minimized",
      );
    };

    React.useEffect(() => {
      if (!contentMounted || disableMotionTransform) return;
      const keepVisible = () => {
        if (!contentRef.current || windowState !== 'normal') return;
        const rect = contentRef.current.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const fitted = fitDialogGeometry({ width: rect.width, height: rect.height, x: position.x, y: position.y }, { width: window.innerWidth, height: window.innerHeight });
        setPosition(current => current.x === fitted.x && current.y === fitted.y ? current : { x: fitted.x, y: fitted.y });
        if (rect.width > fitted.width || rect.height > fitted.height) setDimensions({ width: fitted.width, height: fitted.height });
      };
      keepVisible();
      window.addEventListener('resize', keepVisible);
      return () => window.removeEventListener('resize', keepVisible);
    }, [contentMounted, disableMotionTransform, position.x, position.y, windowState]);

    return (
      <DialogLayerContext.Provider value={zIndex}><DialogPortal>
        {modal && <DialogOverlay />}
        <DialogPrimitive.Content
          ref={setRefs}
          data-dialog-id={dialogId}
          className={cn(
            // Geometry must settle immediately: viewport clamping must never capture an animated intermediate size.
            "dialog-container fixed left-1/2 z-[101] grid w-[95vw] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-0 rounded-[calc(var(--radius)*1.5)] border border-border bg-card text-card-foreground shadow-layered-xl transition-[box-shadow,border-color,background-color] duration-300 ease-out max-h-[95vh] overflow-hidden",
            isActive
              ? "border-primary/50 ring-1 ring-primary/20 shadow-primary/10"
              : "shadow-lg",
            shouldDisableTransformAnimation || isMaximized ? "top-1/2" : "top-[40%]",
            shouldDisableTransformAnimation
              ? "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0"
              : "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:slide-in-from-top-[38%] data-[state=closed]:slide-out-to-top-[38%]",
            isMaximized && "w-screen max-w-none max-h-none rounded-none",
            isMinimized && "max-h-[72px]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background motion-reduce:transition-none sm:rounded-[calc(var(--radius)*1.5)]",
            interactionMode && "transition-none",
            className
          )}
          onInteractOutside={
            preventOutsideClose ? (e) => e.preventDefault() : undefined
          }
          onEscapeKeyDown={event => {
            if (isActive) onEscapeKeyDown?.(event);
            else { event.preventDefault(); window.dispatchEvent(new Event('bauplan:close-active-dialog')); }
          }}
          onMouseDown={(e) => {
            handleContentMouseDown(e);
            focusDialog(dialogId);
          }}
          onFocusCapture={(e) => {
            focusDialog(dialogId);
            onFocusCapture?.(e);
          }}
          style={{ ...combinedStyle, zIndex }}
          {...props}
        >
          {fieldSafety.available && <div role="status" className="border-b bg-muted p-3 text-sm" data-dialog-drag-ignore>
            <p>Ein Zwischenentwurf ist in dieser Sitzung vorhanden. Wiederherstellen ersetzt passende Eingabefelder; Dateien und Unterschriften sind nicht enthalten.</p>
            <div className="mt-2 flex flex-wrap gap-3"><button type="button" className="underline" onClick={fieldSafety.restore}>Zwischenentwurf wiederherstellen</button><button type="button" className="underline" onClick={fieldSafety.discard}>Zwischenentwurf verwerfen</button></div>
          </div>}
          {fieldSafety.status && <p role="status" className="px-4 py-2 text-xs text-muted-foreground">{fieldSafety.status === 'failed' ? 'Zwischensicherung fehlgeschlagen. Fenster offen lassen und Eingaben regulär speichern.' : fieldSafety.status === 'restored' ? 'Zwischenentwurf wiederhergestellt – bitte vor dem Speichern prüfen.' : 'Eingabefelder in dieser Sitzung zwischengesichert.'}</p>}
          {children}
          {!hideDefaultClose && (
            <div
              className="absolute right-3 top-3 z-20 flex items-center gap-1"
              data-dialog-drag-ignore
            >
              <button
                type="button"
                aria-label={isMinimized ? "Fenster wiederherstellen" : "Fenster minimieren"}
                className="rounded-[var(--radius)] border border-transparent p-1.5 text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground"
                onClick={toggleMinimize}
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={isMaximized ? "Fenster wiederherstellen" : "Fenster maximieren"}
                className="rounded-[var(--radius)] border border-transparent p-1.5 text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground"
                onClick={toggleMaximize}
              >
                {isMaximized ? (
                  <Minimize2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => requestClose()}
                aria-label="Dialog schliessen"
                className="rounded-[var(--radius)] border border-transparent p-1.5 text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 focus:ring-offset-background disabled:pointer-events-none"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">Schliessen</span>
              </button>
            </div>
          )}

          {resizable && (
            <>
              <span
                aria-hidden="true"
                className="absolute top-0 left-4 right-4 h-1 cursor-ns-resize hover:bg-primary/20 transition-colors"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  startResize(event, "n");
                }}
              />
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-4 right-4 h-1 cursor-ns-resize hover:bg-primary/20 transition-colors"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  startResize(event, "s");
                }}
              />
              <span
                aria-hidden="true"
                className="absolute left-0 top-4 bottom-4 w-1 cursor-ew-resize hover:bg-primary/20 transition-colors"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  startResize(event, "w");
                }}
              />
              <span
                aria-hidden="true"
                className="absolute right-0 top-4 bottom-4 w-1 cursor-ew-resize hover:bg-primary/20 transition-colors"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  startResize(event, "e");
                }}
              />
              <span
                aria-hidden="true"
                className="absolute top-0 left-0 w-4 h-4 cursor-nwse-resize"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  startResize(event, "nw");
                }}
              />
              <span
                aria-hidden="true"
                className="absolute top-0 right-0 w-4 h-4 cursor-nesw-resize"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  startResize(event, "ne");
                }}
              />
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 w-4 h-4 cursor-nesw-resize"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  startResize(event, "sw");
                }}
              />
              <span
                aria-hidden="true"
                className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  startResize(event, "se");
                }}
              />
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPortal></DialogLayerContext.Provider>
    );
  }
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({
  className,
  ...props
}, ref) => (
  <div
    ref={ref}
    className={cn(
      "flex flex-col space-y-1.5 border-b border-border/50 bg-background/50 px-4 pb-3 pt-4 pr-24 text-center sm:px-6 sm:text-left cursor-move",
      className
    )}
    data-dialog-drag-handle
    {...props}
  />
));
DialogHeader.displayName = "DialogHeader";

const DialogFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({
  className,
  ...props
}, ref) => (
  <div
    ref={ref}
    className={cn(
      "dialog-footer flex flex-col-reverse gap-2 border-t border-border/50 bg-muted/20 px-4 pb-4 pt-4 dialog-sm:flex-row dialog-sm:flex-wrap dialog-sm:justify-end dialog-sm:px-6",
      className
    )}
    {...props}
  />
));
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold leading-none tracking-tight",
      className
    )}
    data-dialog-drag-handle
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  MultiWindowDialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
