import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DraftService } from "@/services/draftService";
import {
  ExternalLink,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

type WidthVariant =
  | "max-w-sm"
  | "max-w-xl"
  | "max-w-2xl"
  | "max-w-3xl"
  | "max-w-4xl"
  | "max-w-5xl"
  | "max-w-6xl"
  | "max-w-7xl"
  | "max-w-[95vw]"
  | "max-w-[98vw]"
  | "fit-content"
  | "auto";

type WindowState = "normal" | "minimized" | "maximized";
type SizeMode = "content" | "manual";

interface DialogFrameProps {
  title: React.ReactNode;
  width?: WidthVariant;
  description?: React.ReactNode;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  fullscreen?: boolean;
  showFullscreenToggle?: boolean;
  showMinimizeToggle?: boolean;
  defaultFullscreen?: boolean;
  resizable?: boolean;
  onClose?: () => void;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  preventOutsideClose?: boolean;
  storageKey?: string;
  modal?: boolean;
  bodyClassName?: string;
  windowClassName?: string;
  sizeMode?: SizeMode;
  autosave?: boolean;
  autosaveKey?: string;
}

type WindowSize = {
  width: number;
  height: number;
};

type WindowPosition = {
  x: number;
  y: number;
};

const WIDTH_LIMITS: Record<Exclude<WidthVariant, "fit-content" | "auto">, number> =
  {
    "max-w-sm": 384,
    "max-w-xl": 576,
    "max-w-2xl": 672,
    "max-w-3xl": 768,
    "max-w-4xl": 896,
    "max-w-5xl": 1024,
    "max-w-6xl": 1152,
    "max-w-7xl": 1280,
    "max-w-[95vw]": Number.POSITIVE_INFINITY,
    "max-w-[98vw]": Number.POSITIVE_INFINITY,
  };

const DEFAULT_MIN_WIDTH = 420;
const DEFAULT_MIN_HEIGHT = 320;
let dialogCascadeIndex = 0;

const getViewportLimits = () => {
  if (typeof window === "undefined") {
    return { maxWidth: 1440, maxHeight: 960 };
  }

  return {
    maxWidth: Math.max(DEFAULT_MIN_WIDTH, window.innerWidth - 40),
    maxHeight: Math.max(DEFAULT_MIN_HEIGHT, window.innerHeight - 40),
  };
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

const resolveWidthCap = (width: WidthVariant, explicitMaxWidth?: number) => {
  const viewportMaxWidth = getViewportLimits().maxWidth;
  const widthLimit =
    width === "fit-content" || width === "auto"
      ? viewportMaxWidth
      : WIDTH_LIMITS[width];

  return Math.min(explicitMaxWidth ?? viewportMaxWidth, widthLimit, viewportMaxWidth);
};

type DraftFieldValue =
  | string
  | boolean
  | string[]
  | { value: string; checked: boolean };

type DraftSnapshot = Record<string, DraftFieldValue>;

const getCascadePosition = (): WindowPosition => {
  dialogCascadeIndex = (dialogCascadeIndex + 1) % 8;
  const offset = dialogCascadeIndex * 28;
  return {
    x: offset - 84,
    y: offset - 48,
  };
};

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

export function DialogFrame({
  title,
  width = "auto",
  description,
  headerActions,
  children,
  footer,
  fullscreen,
  showFullscreenToggle = true,
  showMinimizeToggle = true,
  defaultFullscreen,
  resizable = true,
  onClose,
  minWidth = DEFAULT_MIN_WIDTH,
  maxWidth,
  minHeight = DEFAULT_MIN_HEIGHT,
  maxHeight,
  preventOutsideClose = true,
  storageKey,
  modal = false,
  bodyClassName,
  windowClassName,
  sizeMode = "content",
  autosave = true,
  autosaveKey,
}: DialogFrameProps) {
  const finalStorageKey =
    storageKey ||
    (typeof title === "string"
      ? `dialog-state-${title.replace(/\s+/g, "-").toLowerCase()}`
      : undefined);
  const draftStorageKey = autosaveKey || (finalStorageKey ? `${finalStorageKey}.draft` : undefined);

  const [windowState, setWindowState] = useState<WindowState>(
    defaultFullscreen ? "maximized" : "normal",
  );
  const [size, setSize] = useState<WindowSize | null>(null);
  const [position, setPosition] = useState<WindowPosition>({ x: 0, y: 0 });
  const [hasManualSize, setHasManualSize] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const contentRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const draftSaveTimeoutRef = useRef<number | null>(null);
  const isDragging = useRef(false);
  const isResizing = useRef(false);
  const resizeDirection = useRef<string>("");
  const previousNormalStateRef = useRef<{
    size: WindowSize | null;
    position: WindowPosition;
  }>({
    size: null,
    position: { x: 0, y: 0 },
  });
  const startPos = useRef({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    posX: 0,
    posY: 0,
    lastX: 0,
    lastY: 0,
    lastWidth: 0,
    lastHeight: 0,
  });

  const isMaximized = fullscreen ?? windowState === "maximized";
  const isMinimized = windowState === "minimized";
  const resolvedMaxWidth = useMemo(
    () => resolveWidthCap(width, maxWidth),
    [maxWidth, width],
  );
  const resolvedMaxHeight = useMemo(() => {
    const viewportMaxHeight = getViewportLimits().maxHeight;
    return Math.min(maxHeight ?? viewportMaxHeight, viewportMaxHeight);
  }, [maxHeight]);
  const autoSizeEnabled =
    sizeMode === "content" && !isMaximized && !isMinimized && !hasManualSize;

  useEffect(() => {
    if (typeof window === "undefined" || !finalStorageKey) {
      return;
    }

    const saved = localStorage.getItem(finalStorageKey);
    if (saved) {
      return;
    }

    setPosition(getCascadePosition());
  }, [finalStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined" || !finalStorageKey) {
      return;
    }

    const saved = localStorage.getItem(finalStorageKey);
    if (!saved) {
      return;
    }

    try {
      const parsed = JSON.parse(saved);
      if (typeof parsed.x === "number" && typeof parsed.y === "number") {
        setPosition({ x: parsed.x, y: parsed.y });
      }

      if (typeof parsed.width === "number" && typeof parsed.height === "number") {
        setSize({
          width: clamp(parsed.width, minWidth, resolvedMaxWidth),
          height: clamp(parsed.height, minHeight, resolvedMaxHeight),
        });
        setHasManualSize(true);
      }
    } catch (error) {
      console.error("Failed to parse dialog state", error);
    }
  }, [finalStorageKey, minHeight, minWidth, resolvedMaxHeight, resolvedMaxWidth]);

  useEffect(() => {
    if (!autosave || !draftStorageKey || !bodyRef.current) {
      return;
    }

    let cancelled = false;

    const restoreDraft = async () => {
      const savedDraft = await DraftService.load<DraftSnapshot>(draftStorageKey);
      if (!savedDraft || cancelled || !bodyRef.current) {
        return;
      }

      applyDraftFields(bodyRef.current, savedDraft);
      setDraftRestored(true);
    };

    const timeoutId = window.setTimeout(() => {
      void restoreDraft();
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [autosave, draftStorageKey]);

  useEffect(() => {
    if (!autosave || !draftStorageKey || !bodyRef.current) {
      return;
    }

    const saveDraft = () => {
      if (!bodyRef.current) {
        return;
      }

      const snapshot = serializeDraftFields(bodyRef.current);
      void DraftService.save(draftStorageKey, snapshot);
      setDraftSavedAt(Date.now());
    };

    const scheduleSave = () => {
      if (draftSaveTimeoutRef.current) {
        window.clearTimeout(draftSaveTimeoutRef.current);
      }

      draftSaveTimeoutRef.current = window.setTimeout(saveDraft, 300);
    };

    const bodyElement = bodyRef.current;
    bodyElement.addEventListener("input", scheduleSave, true);
    bodyElement.addEventListener("change", scheduleSave, true);
    window.addEventListener("beforeunload", saveDraft);

    return () => {
      if (draftSaveTimeoutRef.current) {
        window.clearTimeout(draftSaveTimeoutRef.current);
      }
      saveDraft();
      bodyElement.removeEventListener("input", scheduleSave, true);
      bodyElement.removeEventListener("change", scheduleSave, true);
      window.removeEventListener("beforeunload", saveDraft);
    };
  }, [autosave, draftStorageKey]);

  useEffect(() => {
    if (
      !finalStorageKey ||
      isMaximized ||
      isMinimized ||
      typeof window === "undefined" ||
      !size
    ) {
      return;
    }

    localStorage.setItem(
      finalStorageKey,
      JSON.stringify({
        width: size.width,
        height: size.height,
        x: position.x,
        y: position.y,
      }),
    );
  }, [finalStorageKey, isMaximized, isMinimized, position, size]);

  const measureContent = useCallback(() => {
    if (!bodyRef.current || isMaximized || isMinimized || hasManualSize) {
      return;
    }

    const bodyWidth = Math.max(
      bodyRef.current.scrollWidth,
      bodyRef.current.getBoundingClientRect().width,
    );
    const bodyHeight = Math.max(
      bodyRef.current.scrollHeight,
      bodyRef.current.getBoundingClientRect().height,
    );
    const headerHeight = headerRef.current?.getBoundingClientRect().height ?? 72;
    const footerHeight = footerRef.current?.getBoundingClientRect().height ?? 0;
    const chromeHeight = headerHeight + footerHeight;
    const horizontalPadding = 32;
    const verticalPadding = 32;

    const nextWidth = clamp(
      Math.ceil(bodyWidth + horizontalPadding),
      minWidth,
      resolvedMaxWidth,
    );
    const nextHeight = clamp(
      Math.ceil(bodyHeight + chromeHeight + verticalPadding),
      minHeight,
      resolvedMaxHeight,
    );

    setSize((current) => {
      if (current && current.width === nextWidth && current.height === nextHeight) {
        return current;
      }

      return { width: nextWidth, height: nextHeight };
    });
  }, [
    hasManualSize,
    isMaximized,
    isMinimized,
    minHeight,
    minWidth,
    resolvedMaxHeight,
    resolvedMaxWidth,
  ]);

  useEffect(() => {
    if (!autoSizeEnabled || !bodyRef.current) {
      return;
    }

    measureContent();
    const observer = new ResizeObserver(() => {
      measureContent();
    });

    observer.observe(bodyRef.current);
    return () => observer.disconnect();
  }, [autoSizeEnabled, measureContent]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().includes("MAC");
      const modifier = isMac ? event.metaKey : event.ctrlKey;

      if (event.key === "Escape" && onClose) {
        onClose();
      } else if (modifier && event.key.toLowerCase() === "m") {
        event.preventDefault();
        setWindowState((current) =>
          current === "maximized" ? "normal" : "maximized",
        );
      } else if (modifier && event.key === "-") {
        event.preventDefault();
        setWindowState((current) =>
          current === "minimized" ? "normal" : "minimized",
        );
      } else if (modifier && event.key.toLowerCase() === "w" && onClose) {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      if (isDragging.current && contentRef.current) {
        const deltaX = event.screenX - startPos.current.x;
        const deltaY = event.screenY - startPos.current.y;
        const newX = startPos.current.posX + deltaX;
        const newY = startPos.current.posY + deltaY;

        contentRef.current.style.transform = `translate3d(calc(-50% + ${newX}px), calc(-50% + ${newY}px), 0)`;
        startPos.current.lastX = newX;
        startPos.current.lastY = newY;
        document.body.style.cursor = "move";
      }

      if (!isResizing.current || !contentRef.current || !size) {
        return;
      }

      const deltaX = event.screenX - startPos.current.x;
      const deltaY = event.screenY - startPos.current.y;
      const direction = resizeDirection.current;

      let newWidth = startPos.current.width;
      let newHeight = startPos.current.height;

      if (direction.includes("e")) newWidth = startPos.current.width + deltaX;
      if (direction.includes("w")) newWidth = startPos.current.width - deltaX;
      if (direction.includes("s")) newHeight = startPos.current.height + deltaY;
      if (direction.includes("n")) newHeight = startPos.current.height - deltaY;

      newWidth = clamp(newWidth, minWidth, resolvedMaxWidth);
      newHeight = clamp(newHeight, minHeight, resolvedMaxHeight);

      const widthDelta = newWidth - startPos.current.width;
      const heightDelta = newHeight - startPos.current.height;

      let nextX = startPos.current.posX;
      let nextY = startPos.current.posY;

      if (direction.includes("e")) nextX = startPos.current.posX + widthDelta / 2;
      if (direction.includes("w")) nextX = startPos.current.posX - widthDelta / 2;
      if (direction.includes("s")) nextY = startPos.current.posY + heightDelta / 2;
      if (direction.includes("n")) nextY = startPos.current.posY - heightDelta / 2;

      contentRef.current.style.width = `${newWidth}px`;
      contentRef.current.style.height = `${newHeight}px`;
      contentRef.current.style.transform = `translate3d(calc(-50% + ${nextX}px), calc(-50% + ${nextY}px), 0)`;

      startPos.current.lastWidth = newWidth;
      startPos.current.lastHeight = newHeight;
      startPos.current.lastX = nextX;
      startPos.current.lastY = nextY;
    };

    const handleMouseUp = (event: MouseEvent) => {
      if (isDragging.current) {
        if (event.clientY < 10) {
          setWindowState("maximized");
        } else {
          setPosition({
            x: startPos.current.lastX,
            y: startPos.current.lastY,
          });
        }
      }

      if (isResizing.current) {
        setHasManualSize(true);
        setSize({
          width: startPos.current.lastWidth,
          height: startPos.current.lastHeight,
        });
        setPosition({
          x: startPos.current.lastX,
          y: startPos.current.lastY,
        });
      }

      isDragging.current = false;
      isResizing.current = false;
      resizeDirection.current = "";
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [
    minHeight,
    minWidth,
    resolvedMaxHeight,
    resolvedMaxWidth,
    size,
  ]);

  useEffect(() => {
    if (!isMaximized) {
      return;
    }

    previousNormalStateRef.current = {
      size,
      position,
    };
  }, [isMaximized, position, size]);

  const handleResizeStart = useCallback(
    (event: React.MouseEvent, direction: string) => {
      if (isMaximized || isMinimized || !contentRef.current) {
        return;
      }

      const rect = contentRef.current.getBoundingClientRect();
      event.preventDefault();
      event.stopPropagation();

      isResizing.current = true;
      resizeDirection.current = direction;
      document.body.style.userSelect = "none";

      startPos.current = {
        x: event.screenX,
        y: event.screenY,
        width: rect.width,
        height: rect.height,
        posX: position.x,
        posY: position.y,
        lastX: position.x,
        lastY: position.y,
        lastWidth: rect.width,
        lastHeight: rect.height,
      };
    },
    [isMaximized, isMinimized, position],
  );

  const handleDragStart = useCallback(
    (event: React.MouseEvent) => {
      if (isMaximized || isMinimized || !contentRef.current) {
        return;
      }

      if ((event.target as HTMLElement).closest("button, input, select, textarea")) {
        return;
      }

      const rect = contentRef.current.getBoundingClientRect();
      event.preventDefault();
      event.stopPropagation();

      isDragging.current = true;
      document.body.style.userSelect = "none";

      startPos.current = {
        x: event.screenX,
        y: event.screenY,
        width: rect.width,
        height: rect.height,
        posX: position.x,
        posY: position.y,
        lastX: position.x,
        lastY: position.y,
        lastWidth: rect.width,
        lastHeight: rect.height,
      };
    },
    [isMaximized, isMinimized, position],
  );

  const toggleMaximize = useCallback(() => {
    if (fullscreen !== undefined) {
      return;
    }

    setWindowState((current) => {
      if (current === "maximized") {
        setPosition(previousNormalStateRef.current.position);
        if (previousNormalStateRef.current.size) {
          setSize(previousNormalStateRef.current.size);
        }
        return "normal";
      }

      previousNormalStateRef.current = { size, position };
      return "maximized";
    });
  }, [fullscreen, position, size]);

  const toggleMinimize = useCallback(() => {
    setWindowState((current) => (current === "minimized" ? "normal" : "minimized"));
  }, []);

  const bodyOverflowClass = size && size.height >= resolvedMaxHeight ? "overflow-auto" : "overflow-visible";
  const draftStatusLabel = draftRestored
    ? "Entwurf wiederhergestellt"
    : draftSavedAt
      ? "Automatisch gesichert"
      : autosave && draftStorageKey
        ? "Autosave aktiv"
        : null;

  return (
    <DialogContent
      ref={contentRef}
      hideDefaultClose
      preventOutsideClose={preventOutsideClose}
      disableMotionTransform
      draggable={false}
      resizable={false}
      autosave={false}
      modal={modal}
      className={cn(
        "flex flex-col p-0 overflow-hidden border-border/40 bg-background/92 backdrop-blur-2xl shadow-layered-xl transition-[width,height,transform,border-radius] duration-200 ease-out",
        isMaximized ? "h-[100dvh] w-screen max-h-none max-w-none rounded-none" : "rounded-[calc(var(--radius)*1.5)]",
        isMinimized && "h-auto min-h-0",
        windowClassName,
      )}
      style={{
        transform: isMaximized
          ? "translate3d(-50%, -50%, 0)"
          : `translate3d(calc(-50% + ${position.x}px), calc(-50% + ${position.y}px), 0)`,
        width: isMaximized ? undefined : size?.width ? `${size.width}px` : undefined,
        height:
          isMaximized || isMinimized || !size?.height
            ? undefined
            : `${size.height}px`,
        minWidth: isMaximized ? undefined : `${minWidth}px`,
        minHeight: isMinimized ? "auto" : isMaximized ? undefined : `${minHeight}px`,
        maxWidth: isMaximized ? undefined : `${resolvedMaxWidth}px`,
        maxHeight: isMaximized ? undefined : `${resolvedMaxHeight}px`,
      }}
    >
      <DialogHeader
        ref={headerRef}
        className="flex-shrink-0 cursor-move select-none border-b border-border/50 bg-background/60 pb-3 pl-4 pr-2 sm:pl-6 sm:pr-3"
        data-dialog-drag-handle
        onMouseDown={handleDragStart}
        onDoubleClick={toggleMaximize}
      >
        <div className="flex items-center justify-between gap-3 pt-3">
          <div className="min-w-0 flex-1 flex items-center gap-3">
            <Move className="h-4 w-4 flex-shrink-0 text-muted-foreground/70" />
            <DialogTitle className="truncate font-semibold tracking-tight">
              {title}
            </DialogTitle>
            {headerActions}
          </div>

          <div
            className="flex flex-shrink-0 items-center gap-1"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 transition-colors hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400"
              aria-label="Als eigenes Programmfenster öffnen"
              title="Als eigenes Programmfenster öffnen"
              onClick={async (event) => {
                event.preventDefault();
                const titleStr =
                  typeof title === "string" ? title.toLowerCase() : "dialog";
                const routeId = titleStr.includes("speicher")
                  ? "storage-warning"
                  : window.location.pathname || "/";

                try {
                  if (window.desktop?.openTearOff) {
                    await window.desktop.openTearOff(
                      routeId,
                      typeof title === "string" ? title : "Fenster",
                      size?.width || 900,
                      size?.height || 680,
                    );
                    onClose?.();
                    return;
                  }

                } catch (error) {
                  console.error("Failed to open tear-off window:", error);
                }

                alert(
                  "Echte Desktop-Fenster werden nur in der installierbaren App unterstützt.",
                );
              }}
            >
              <ExternalLink className="h-4 w-4" />
            </Button>
            {showMinimizeToggle && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 transition-colors hover:bg-yellow-500/10 hover:text-yellow-600 dark:hover:text-yellow-400"
                aria-label={isMinimized ? "Fenster wiederherstellen" : "Fenster minimieren"}
                title={isMinimized ? "Wiederherstellen" : "Minimieren"}
                onClick={toggleMinimize}
              >
                <Minus className="h-4 w-4" />
              </Button>
            )}
            {showFullscreenToggle && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 transition-colors hover:bg-green-500/10 hover:text-green-600 dark:hover:text-green-400"
                aria-label={isMaximized ? "Fenster wiederherstellen" : "Fenster maximieren"}
                title={isMaximized ? "Wiederherstellen" : "Maximieren"}
                onClick={toggleMaximize}
              >
                {isMaximized ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </Button>
            )}
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 transition-colors hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                aria-label="Fenster schließen"
                title="Schließen"
                onClick={onClose}
              >
                <X className="h-4 w-4" />
              </Button>
            </DialogClose>
          </div>
        </div>
        {description && !isMinimized && (
          <div className="mt-1 text-xs text-muted-foreground/80">{description}</div>
        )}
        {!isMinimized && draftStatusLabel && (
          <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground/80">
            <span className="inline-flex rounded-full border border-border/60 bg-background/60 px-2 py-0.5">
              {draftStatusLabel}
            </span>
            {draftStorageKey && (
              <button
                type="button"
                className="text-xs underline underline-offset-2 hover:text-foreground"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={async () => {
                  await DraftService.clear(draftStorageKey);
                  setDraftRestored(false);
                  setDraftSavedAt(null);
                }}
              >
                Entwurf löschen
              </button>
            )}
          </div>
        )}
      </DialogHeader>

      {!isMinimized && (
        <>
          <div
            ref={bodyRef}
            className={cn(
              "min-h-0 flex-1 bg-card/50 px-4 py-4 sm:px-6",
              bodyOverflowClass,
              bodyClassName,
            )}
          >
            {children}
          </div>

          {footer && (
            <DialogFooter
              ref={footerRef}
              className="flex-shrink-0 border-t border-border/50 bg-muted/20 px-4 pb-4 pt-4 sm:px-6"
            >
              {footer}
            </DialogFooter>
          )}
        </>
      )}

      {resizable && !isMaximized && !isMinimized && (
        <>
          <div
            className="absolute bottom-0 right-0 z-50 h-5 w-5 cursor-nwse-resize"
            onMouseDown={(event) => handleResizeStart(event, "se")}
          />
          <div
            className="absolute bottom-0 left-0 z-50 h-5 w-5 cursor-nesw-resize"
            onMouseDown={(event) => handleResizeStart(event, "sw")}
          />
          <div
            className="absolute top-0 right-0 z-50 h-5 w-5 cursor-nesw-resize"
            onMouseDown={(event) => handleResizeStart(event, "ne")}
          />
          <div
            className="absolute top-0 left-0 z-50 h-5 w-5 cursor-nwse-resize"
            onMouseDown={(event) => handleResizeStart(event, "nw")}
          />
          <div
            className="absolute left-4 right-4 top-0 z-40 h-1.5 cursor-ns-resize hover:bg-primary/20"
            onMouseDown={(event) => handleResizeStart(event, "n")}
          />
          <div
            className="absolute bottom-0 left-4 right-4 z-40 h-1.5 cursor-ns-resize hover:bg-primary/20"
            onMouseDown={(event) => handleResizeStart(event, "s")}
          />
          <div
            className="absolute bottom-4 left-0 top-4 z-40 w-1.5 cursor-ew-resize hover:bg-primary/20"
            onMouseDown={(event) => handleResizeStart(event, "w")}
          />
          <div
            className="absolute bottom-4 right-0 top-4 z-40 w-1.5 cursor-ew-resize hover:bg-primary/20"
            onMouseDown={(event) => handleResizeStart(event, "e")}
          />
        </>
      )}
    </DialogContent>
  );
}

export default DialogFrame;
