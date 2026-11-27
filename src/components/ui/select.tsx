import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";
import { DialogLayerContext } from "@/contexts/DialogManagerContext";

const SelectOpenContext = React.createContext<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
} | null>(null);

function Select({ open, defaultOpen = false, onOpenChange, ...props }: React.ComponentProps<typeof SelectPrimitive.Root>) {
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const actualOpen = open ?? internalOpen;
  const changeOpen = React.useCallback((next: boolean) => {
    if (open === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  }, [open, onOpenChange]);
  const state = React.useMemo(() => ({ open: actualOpen, onOpenChange: changeOpen }), [actualOpen, changeOpen]);
  return <SelectOpenContext.Provider value={state}>
    <SelectPrimitive.Root {...props} open={actualOpen} onOpenChange={changeOpen} />
  </SelectOpenContext.Provider>;
}

const SelectGroup = SelectPrimitive.Group;

const SelectValue = SelectPrimitive.Value;

const selectTriggerVariants = cva(
  "group flex min-w-0 max-w-full w-full items-center justify-between gap-2 whitespace-normal rounded-[calc(var(--radius)+2px)] border border-border bg-card text-left font-medium text-foreground transition-[background-color,border-color,color,box-shadow] duration-150 ease-out ring-offset-background data-[placeholder]:text-muted-foreground focus-visible:outline-none focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background hover:border-ring/60 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none data-[state=open]:shadow-layered-md data-[state=open]:border-ring/70 [&>span]:min-w-0 [&>span]:[overflow-wrap:anywhere]",
  {
    variants: {
      size: {
        sm: "h-auto min-h-9 px-2.5 py-2 text-sm [&_svg]:h-3.5 [&_svg]:w-3.5",
        default: "h-auto min-h-11 px-3 py-2 text-sm [&_svg]:h-4 [&_svg]:w-4",
        lg: "h-auto min-h-12 px-4 py-2.5 text-base [&_svg]:h-4 [&_svg]:w-4",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
);

export interface SelectTriggerProps
  extends React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>,
    VariantProps<typeof selectTriggerVariants> {}

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  SelectTriggerProps
>(({ className, children, size, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(selectTriggerVariants({ size, className }))}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown className="shrink-0 opacity-60 transition-transform duration-150 ease-out group-data-[state=open]:rotate-180" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn(
      "flex cursor-default items-center justify-center py-1",
      className
    )}
    {...props}
  >
    <ChevronUp className="h-4 w-4" />
  </SelectPrimitive.ScrollUpButton>
));
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName;

const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn(
      "flex cursor-default items-center justify-center py-1",
      className
    )}
    {...props}
  >
    <ChevronDown className="h-4 w-4" />
  </SelectPrimitive.ScrollDownButton>
));
SelectScrollDownButton.displayName =
  SelectPrimitive.ScrollDownButton.displayName;

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = "popper", style, onEscapeKeyDown, ...props }, ref) => {
  const layer = React.useContext(DialogLayerContext);
  const selection = React.useContext(SelectOpenContext);
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const setRefs = React.useCallback((node: HTMLDivElement | null) => {
    contentRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }, [ref]);

  React.useLayoutEffect(() => {
    if (!selection?.open) return;
    // Radix's document-level layer listeners settle in passive effects.
    // Escape may arrive before an older dialog listener has been removed.
    // Own only Escape originating inside THIS connected, open selection;
    // leave other keys, windows and popup focus handling to Radix.
    const escape = (event: KeyboardEvent) => {
      const content = contentRef.current;
      if (event.key !== "Escape" || event.defaultPrevented || !content?.isConnected ||
          !(event.target instanceof Node) || !content.contains(event.target)) return;
      onEscapeKeyDown?.(event);
      const vetoed = event.defaultPrevented;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!vetoed) selection.onOpenChange(false);
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [selection, onEscapeKeyDown]);

  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        ref={setRefs}
        className={cn(
          "relative z-[120] max-h-[min(24rem,var(--radix-select-content-available-height,24rem))] min-w-[min(8rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-hidden rounded-[calc(var(--radius)+2px)] border border-border bg-popover text-popover-foreground shadow-layered-lg",
          "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
          position === "popper" &&
            "w-[var(--radix-select-trigger-width)] data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
          className
        )}
        position={position}
        onEscapeKeyDown={onEscapeKeyDown}
        style={{ ...(layer === undefined ? {} : { zIndex: layer + 1 }), ...style }}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "min-w-0 max-w-full p-1",
            position === "popper" && "w-full"
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
});
SelectContent.displayName = SelectPrimitive.Content.displayName;

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn("min-w-0 max-w-full py-1.5 pl-8 pr-2 text-sm font-semibold [overflow-wrap:anywhere]", className)}
    {...props}
  />
));
SelectLabel.displayName = SelectPrimitive.Label.displayName;

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex min-h-11 min-w-0 w-full cursor-pointer select-none items-center whitespace-normal rounded-[calc(var(--radius)*0.9)] py-2 pl-8 pr-2 text-sm outline-none transition-colors duration-150 ease-out [overflow-wrap:anywhere] [&>span:last-child]:min-w-0",
      "focus:bg-accent focus:text-accent-foreground",
      "hover:bg-accent/40",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className
    )}
    {...props}
  >
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-4 w-4 text-primary" />
      </SelectPrimitive.ItemIndicator>
    </span>

    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-muted", className)}
    {...props}
  />
));
SelectSeparator.displayName = SelectPrimitive.Separator.displayName;

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
};
