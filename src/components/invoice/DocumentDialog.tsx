import type { ComponentProps, ReactNode } from 'react';
import { Dialog, DialogDescription } from '@/components/ui/dialog';
import { DialogFrame } from '@/components/ui/dialog-frame';
import { useDialogSafety } from '@/components/ui/dialog-safety';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Focused, opaque form surface shared by the central document workflows. */
export function DocumentDialog({ open, onOpenChange, title, description, summary, children, footer, className, width, busy = false, cancelLabel = 'Abbrechen', dirty, autosaveKey }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; summary?: string;
  children: ReactNode; footer: ReactNode; className?: string; width?: ComponentProps<typeof DialogFrame>['width']; busy?: boolean; cancelLabel?: string; dirty?: boolean; autosaveKey?: string;
}) {
  const headerSummary = summary?.trim();
  return <Dialog modal open={open} busy={busy} dirty={dirty} onOpenChange={onOpenChange}>
    <DialogFrame modal title={title} description={headerSummary ? <p data-document-summary>{headerSummary}</p> : <DialogDescription>{description}</DialogDescription>} busy={busy} closeLabel="Dialog schließen"
      width={width ?? (className?.includes('max-w-5xl') ? 'max-w-5xl' : 'max-w-3xl')} showMinimizeToggle={false}
      autosave={Boolean(autosaveKey)} autosaveKey={autosaveKey}
      windowClassName={cn('dark:[color-scheme:dark]', className)}
      bodyClassName="[&_input]:border-muted-foreground/60 [&_textarea]:border-muted-foreground/60 [&_select]:border-muted-foreground/60"
      footer={<DocumentFooter busy={busy} cancelLabel={cancelLabel}>{footer}</DocumentFooter>}>
      <div className="space-y-6">
        {headerSummary && <DialogDescription data-document-instructions className="leading-relaxed [overflow-wrap:anywhere]">{description}</DialogDescription>}
        {children}
      </div>
    </DialogFrame>
  </Dialog>;
}

function DocumentFooter({ children, busy, cancelLabel }: { children: ReactNode; busy: boolean; cancelLabel: string }) {
  const { requestClose } = useDialogSafety();
  return <><Button type="button" variant="outline" disabled={busy} onClick={() => requestClose()}>{cancelLabel}</Button>{children}</>;
}
