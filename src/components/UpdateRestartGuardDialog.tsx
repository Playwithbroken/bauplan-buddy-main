import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  updateDraftGuard,
  type UpdateRestartReadiness,
} from '@/services/updateDraftGuard';

export interface UpdateRestartGuardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetLabel: string;
  versionLabel?: string;
  onConfirmRestart: () => void | Promise<void>;
}

function formatTimeDe(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function UpdateRestartGuardDialog({
  open,
  onOpenChange,
  targetLabel,
  versionLabel,
  onConfirmRestart,
}: UpdateRestartGuardDialogProps) {
  const [readiness, setReadiness] = useState<UpdateRestartReadiness>(() =>
    updateDraftGuard.evaluateReadiness(),
  );
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReadiness(updateDraftGuard.evaluateReadiness());
    return updateDraftGuard.subscribe(() => {
      setReadiness(updateDraftGuard.evaluateReadiness());
    });
  }, [open]);

  const handleConfirm = async () => {
    const latest = updateDraftGuard.evaluateReadiness();
    setReadiness(latest);
    if (!latest.canRestart) return;
    setConfirming(true);
    try {
      await onConfirmRestart();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {targetLabel}
            {versionLabel ? ` (${versionLabel})` : ''}
          </DialogTitle>
          <DialogDescription>
            Vor dem Neustart prüft die Anwendung alle offenen Eingabeentwürfe und laufenden Vorgänge.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-sm">
          {readiness.activeOperations.length > 0 && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-destructive/50 bg-destructive/10 p-3"
            >
              <div className="flex items-center gap-2 font-medium text-destructive">
                <Loader2 className="h-4 w-4 animate-spin" />
                Laufende Vorgänge blockieren den Neustart
              </div>
              <p className="text-xs text-muted-foreground">
                Bitte warten Sie, bis folgende Speicher-, Buchungs-, Upload- oder Versandvorgänge abgeschlossen sind:
              </p>
              <ul className="list-inside list-disc space-y-1 text-xs">
                {readiness.activeOperations.map(op => (
                  <li key={op.id}>
                    {op.label} (seit {formatTimeDe(op.startedAt)})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {readiness.failedDrafts.length > 0 && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-destructive/50 bg-destructive/10 p-3"
            >
              <div className="flex items-center gap-2 font-medium text-destructive">
                <AlertTriangle className="h-4 w-4" />
                Entwurfssicherung fehlgeschlagen
              </div>
              <p className="text-xs text-muted-foreground">
                Mindestens ein offenes Fenster konnte nicht als Entwurf gesichert werden. Bitte speichern oder klären Sie diese Eingaben vor dem Neustart:
              </p>
              <ul className="list-inside list-disc space-y-1 text-xs">
                {readiness.failedDrafts.map(draft => (
                  <li key={draft.id}>{draft.label}</li>
                ))}
              </ul>
            </div>
          )}

          {readiness.savedDrafts.length > 0 && (
            <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                Gesicherte Entwürfe ({readiness.savedDrafts.length})
              </div>
              <p className="text-xs text-muted-foreground">
                Diese offenen Eingaben sind kontogebunden gesichert und können nach dem Neustart wiederaufgenommen werden:
              </p>
              <ul className="space-y-1 text-xs">
                {readiness.savedDrafts.map(draft => (
                  <li key={draft.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">{draft.label}</span>
                    <Badge variant="secondary">
                      Gesichert {formatTimeDe(draft.updatedAt)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {readiness.canRestart &&
            readiness.savedDrafts.length === 0 && (
              <div className="flex items-center gap-2 rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                Keine ungesicherten Eingaben oder laufenden Vorgänge erkannt. Der Neustart kann sicher durchgeführt werden.
              </div>
            )}
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Später
          </Button>
          <Button
            type="button"
            disabled={!readiness.canRestart || confirming}
            onClick={() => void handleConfirm()}
          >
            {confirming ? (
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Jetzt neu starten &amp; aktualisieren
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
