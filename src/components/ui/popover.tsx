import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"

import { cn } from "@/lib/utils"
import { DialogLayerContext } from "@/contexts/DialogManagerContext"

const PopoverOpenContext = React.createContext<{
  open: boolean
  onOpenChange: (open: boolean) => void
} | null>(null)

function Popover({ open, defaultOpen = false, onOpenChange, ...props }: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen)
  const actualOpen = open ?? internalOpen
  const changeOpen = React.useCallback((next: boolean) => {
    if (open === undefined) setInternalOpen(next)
    onOpenChange?.(next)
  }, [open, onOpenChange])
  const state = React.useMemo(() => ({ open: actualOpen, onOpenChange: changeOpen }), [actualOpen, changeOpen])
  return <PopoverOpenContext.Provider value={state}>
    <PopoverPrimitive.Root {...props} open={actualOpen} onOpenChange={changeOpen} />
  </PopoverOpenContext.Provider>
}

const PopoverTrigger = PopoverPrimitive.Trigger

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "center", sideOffset = 4, collisionPadding = 8, style, onEscapeKeyDown, ...props }, ref) => {
  const layer = React.useContext(DialogLayerContext)
  const popup = React.useContext(PopoverOpenContext)
  const contentRef = React.useRef<HTMLDivElement | null>(null)
  const setRefs = React.useCallback((node: HTMLDivElement | null) => {
    contentRef.current = node
    if (typeof ref === "function") ref(node)
    else if (ref) ref.current = node
  }, [ref])

  React.useLayoutEffect(() => {
    if (!popup?.open) return
    // An older dialog's document listener may still be present until Radix's
    // passive layer effects settle. Own only Escape from this open portal;
    // keep native Tab, outside interaction and focus restoration unchanged.
    const escape = (event: KeyboardEvent) => {
      const content = contentRef.current
      if (event.key !== "Escape" || event.defaultPrevented || !content?.isConnected ||
          !(event.target instanceof Node) || !content.contains(event.target)) return
      onEscapeKeyDown?.(event)
      const vetoed = event.defaultPrevented
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!vetoed) popup.onOpenChange(false)
    }
    window.addEventListener("keydown", escape, true)
    return () => window.removeEventListener("keydown", escape, true)
  }, [popup, onEscapeKeyDown])

  return (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={setRefs}
      align={align}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn(
        "z-[120] min-w-0 w-72 max-w-[min(calc(100vw-1rem),var(--radix-popover-content-available-width,100vw))] max-h-[min(32rem,var(--radix-popover-content-available-height,32rem))] overflow-auto overscroll-contain [overflow-wrap:anywhere] rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        className
      )}
      style={{ ...(layer === undefined ? {} : { zIndex: layer + 1 }), ...style }}
      onEscapeKeyDown={onEscapeKeyDown}
      {...props}
    />
  </PopoverPrimitive.Portal>
  )
})
PopoverContent.displayName = PopoverPrimitive.Content.displayName

export { Popover, PopoverTrigger, PopoverContent }
