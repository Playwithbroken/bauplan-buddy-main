import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Maximize2, Minimize2, Minus, X } from "lucide-react";
import { DraftService } from "@/services/draftService";
import { useDialogManager } from "@/contexts/DialogManagerContext";

import { cn } from "@/lib/utils";

const Dialog = ({
  modal = false,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Root> & {
  modal?: boolean;
}) => <DialogPrimitive.Root modal={modal} {...props} />;

// Multi-window wrapper that allows multiple dialogs to be open simultaneously
const MultiWindowDialog = ({
  modal = false,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Root> & {
  modal?: boolean;
}) => <DialogPrimitive.Root modal={modal} {...props} />;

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
let rawDialogCascadeIndex = 0;

type DraftFieldValue =
  | string
  | boolean
  | string[]
  | { value: string; checked: boolean };

type DraftSnapshot = Record<string, DraftFieldValue>;

const getFieldKey = (element: Element, index: number) => {
  const htmlElement = element as HTMLElement;
  return (
    htmlElement.getAttribute("data-autosave-key") ||
    (htmlElement as HTMLInputElement).name ||
    htmlElement.id ||
    `field-${index}`
  );
};

const serializeDraftFields = (container: HTMLElement): DraftSnapshot => {
  const elements = container.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >("input, textarea, select");
  const snapshot: DraftSnapshot = {};

  elements.forEach((element, index) => {
    if (element.hasAttribute("data-autosave-ignore") || element.disabled) {
      return;
    }

    const key = getFieldKey(element, index);

    if (element instanceof HTMLInputElement) {
      if (element.type === "checkbox") {
        snapshot[key] = element.checked;
        return;
      }

      if (element.type === "radio") {
        snapshot[key] = {
          value: element.value,
          checked: element.checked,
        };
        return;
      }
    }

    if (element instanceof HTMLSelectElement && element.multiple) {
      snapshot[key] = Array.from(element.selectedOptions).map(
        (option) => option.value,
      );
      return;
    }

    snapshot[key] = element.value;
  });

  return snapshot;
};

const applyDraftFields = (container: HTMLElement, snapshot: DraftSnapshot) => {
  const elements = container.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >("input, textarea, select");

  elements.forEach((element, index) => {
    if (element.hasAttribute("data-autosave-ignore") || element.disabled) {
      return;
    }

    const key = getFieldKey(element, index);
    const value = snapshot[key];

    if (value === undefined) {
      return;
    }

    if (element instanceof HTMLInputElement) {
      if (element.type === "checkbox" && typeof value === "boolean") {
        element.checked = value;
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }

      if (
        element.type === "radio" &&
        typeof value === "object" &&
        value !== null &&
        "value" in value &&
        "checked" in value
      ) {
        if (element.value === value.value) {
          element.checked = Boolean(value.checked);
          element.dispatchEvent(new Event("change", { bubbles: true }));
        }
        return;
      }
    }

    if (
      element instanceof HTMLSelectElement &&
      element.multiple &&
      Array.isArray(value)
    ) {
      Array.from(element.options).forEach((option) => {
        option.selected = value.includes(option.value);
      });
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    if (typeof value === "string") {
      element.value = value;
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
};

const getCascadePosition = (): DialogContentPosition => {
  rawDialogCascadeIndex = (rawDialogCascadeIndex + 1) % 8;
  const offset = rawDialogCascadeIndex * 28;
  return { x: offset - 84, y: offset - 48 };
};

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

    React.useEffect(() => {
      registerDialog(dialogId);
      return () => unregisterDialog(dialogId);
    }, [dialogId, registerDialog, unregisterDialog]);

    const zIndex = getZIndex(dialogId);
    const draftStorageKey = autosaveKey || `dialog-draft-${dialogId}`;

    const [position, setPosition] = React.useState<DialogContentPosition>(
      initialPosition ?? getCascadePosition()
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
    const draftSaveTimeoutRef = React.useRef<number | null>(null);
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

    React.useEffect(() => {
      if (!autosave || !contentRef.current) return;

      let cancelled = false;
      const timeoutId = window.setTimeout(async () => {
        const savedDraft = await DraftService.load<DraftSnapshot>(draftStorageKey);
        if (!savedDraft || cancelled || !contentRef.current) {
          return;
        }

        applyDraftFields(contentRef.current, savedDraft);
      }, 80);

      return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
      };
    }, [autosave, draftStorageKey]);

    React.useEffect(() => {
      if (!autosave || !contentRef.current) return;

      const saveDraft = () => {
        if (!contentRef.current) return;
        const snapshot = serializeDraftFields(contentRef.current);
        void DraftService.save(draftStorageKey, snapshot);
      };

      const scheduleSave = () => {
        if (draftSaveTimeoutRef.current) {
          window.clearTimeout(draftSaveTimeoutRef.current);
        }

        draftSaveTimeoutRef.current = window.setTimeout(saveDraft, 300);
      };

      const element = contentRef.current;
      element.addEventListener("input", scheduleSave, true);
      element.addEventListener("change", scheduleSave, true);
      window.addEventListener("beforeunload", saveDraft);

      return () => {
        if (draftSaveTimeoutRef.current) {
          window.clearTimeout(draftSaveTimeoutRef.current);
        }
        saveDraft();
        element.removeEventListener("input", scheduleSave, true);
        element.removeEventListener("change", scheduleSave, true);
        window.removeEventListener("beforeunload", saveDraft);
      };
    }, [autosave, draftStorageKey]);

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
          setPosition({
            x: dragOriginRef.current.x + deltaX,
            y: dragOriginRef.current.y + deltaY,
          });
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

          setDimensions({ width: nextWidth, height: nextHeight });
          setPosition({ x: nextX, y: nextY });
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
      ...(resizable && typeof dimensions.width === "number"
        ? { width: `${dimensions.width}px` }
        : {}),
      ...(resizable && typeof dimensions.height === "number"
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

    return (
      <DialogPortal>
        {modal && <DialogOverlay />}
        <DialogPrimitive.Content
          ref={setRefs}
          className={cn(
            "fixed left-1/2 z-[101] grid w-[95vw] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-0 rounded-[calc(var(--radius)*1.5)] border border-border/50 bg-card/95 backdrop-blur-xl shadow-layered-xl transition-all duration-300 ease-out max-h-[95vh] overflow-hidden",
            isActive
              ? "border-primary/50 ring-1 ring-primary/20 shadow-primary/10"
              : "opacity-90 grayscale-[0.2]",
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
          onEscapeKeyDown={
            preventOutsideClose ? (e) => e.preventDefault() : undefined
          }
          onMouseDown={(e) => {
            handleContentMouseDown(e);
            focusDialog(dialogId);
          }}
          style={{ ...combinedStyle, zIndex }}
          {...props}
        >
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
              <DialogPrimitive.Close
                aria-label="Dialog schliessen"
                className="rounded-[var(--radius)] border border-transparent p-1.5 text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 focus:ring-offset-background disabled:pointer-events-none"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">Schliessen</span>
              </DialogPrimitive.Close>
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
      </DialogPortal>
    );
  }
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 border-b border-border/50 bg-background/50 px-4 pb-3 pt-4 pr-24 text-center sm:px-6 sm:text-left cursor-move",
      className
    )}
    data-dialog-drag-handle
    {...props}
  />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse border-t border-border/50 bg-muted/20 px-4 pb-4 pt-4 sm:flex-row sm:justify-end sm:space-x-2 sm:px-6",
      className
    )}
    {...props}
  />
);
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
