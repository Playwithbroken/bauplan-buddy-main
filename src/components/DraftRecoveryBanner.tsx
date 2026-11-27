import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileClock, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { deviceDraftMaxAgeDays, parseDialogDraft } from '@/domain/dialogDraftFields';

export interface RecoverableDraft {
  storageKey: string;
  label: string;
  savedAt: number;
  route: string;
}

function routeForDraftName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('quote') || lower.includes('angebot') || lower.includes('kalkul')) return '/quotes';
  if (lower.includes('invoice') || lower.includes('rechnung') || lower.includes('worksheet') || lower.includes('arbeitszettel')) return '/invoices';
  if (lower.includes('project') || lower.includes('projekt') || lower.includes('task') || lower.includes('aufgabe')) return '/projects';
  if (lower.includes('order') || lower.includes('einkauf') || lower.includes('liefer')) return '/operations';
  return '/dashboard';
}

function friendlyDraftLabel(rawName: string): string {
  return rawName
    .replace(/^form:/, '')
    .replace(/[-_:]+/g, ' ')
    .trim();
}

export function listAccountDeviceDrafts(organizationId?: string, userId?: string): RecoverableDraft[] {
  if (!organizationId || !userId) return [];
  const prefix = `bauplan.dialog.v1:${encodeURIComponent(organizationId)}:${encodeURIComponent(userId)}:`;
  const found: RecoverableDraft[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const storageKey = window.localStorage.key(i);
      if (!storageKey || !storageKey.startsWith(prefix)) continue;
      const suffix = decodeURIComponent(storageKey.slice(prefix.length));
      // Exclude archive folder destination metadata
      if (suffix === 'calculation-archive') continue;
      const raw = window.localStorage.getItem(storageKey);
      const parsed = parseDialogDraft<Record<string, unknown>>(raw, 200_000, deviceDraftMaxAgeDays);
      if (!parsed || !raw) continue;
      let savedAt = Date.now();
      try {
        const envelope = JSON.parse(raw) as { savedAt?: number };
        if (typeof envelope.savedAt === 'number' && Number.isFinite(envelope.savedAt)) {
          savedAt = envelope.savedAt;
        }
      } catch {
        // fallback to now
      }
      found.push({
        storageKey,
        label: friendlyDraftLabel(suffix),
        savedAt,
        route: routeForDraftName(suffix),
      });
    }
  } catch {
    return [];
  }
  return found.sort((a, b) => b.savedAt - a.savedAt);
}

export function DraftRecoveryBanner() {
  const { user } = useAuth();
  const [drafts, setDrafts] = useState<RecoverableDraft[]>([]);

  const refresh = useCallback(() => {
    setDrafts(listAccountDeviceDrafts(user?.organizationId, user?.id));
  }, [user?.organizationId, user?.id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (!drafts.length) return null;

  const handleDiscard = (storageKey: string) => {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // ignore storage errors
    }
    refresh();
  };

  return (
    <section
      aria-label="Gesicherte Entwürfe wiederaufnehmen"
      className="rounded-xl border border-amber-300/70 bg-amber-50/70 p-4 dark:border-amber-700/60 dark:bg-amber-950/30"
    >
      <div className="flex items-start gap-3">
        <FileClock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <h2 className="text-sm font-semibold">
              Gesicherte Entwürfe für Ihr Konto ({drafts.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Diese lokalen Zwischenentwürfe wurden vor dem Schließen oder einem Update für Ihr aktuelles Firmenkonto gesichert. Buchung, Freigabe und Versand bleiben weiterhin ausdrückliche Aktionen.
            </p>
          </div>
          <ul className="space-y-2">
            {drafts.map(draft => (
              <li
                key={draft.storageKey}
                className="flex flex-col gap-2 rounded-lg border bg-background p-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <span className="font-medium">{draft.label}</span>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">
                      Gesichert:{' '}
                      {new Intl.DateTimeFormat('de-DE', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      }).format(new Date(draft.savedAt))}
                    </Badge>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link to={draft.route}>Wiederaufnehmen</Link>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Entwurf ${draft.label} verwerfen`}
                    onClick={() => handleDiscard(draft.storageKey)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
