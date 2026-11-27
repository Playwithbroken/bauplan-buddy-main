import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  dashboardPreferencesApi,
  PRESET_LABELS,
  type DashboardCardLayoutItem,
  type DashboardPreset,
  type UserDashboardPreferencesResponse,
} from '@/services/api/dashboardPreferences.api';
import {
  projectDrawingsApi,
  type ProjectDrawingItem,
} from '@/services/api/projectDrawings.api';

export function PersonalDashboardPanel() {
  const [prefs, setPrefs] = useState<UserDashboardPreferencesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [drawings, setDrawings] = useState<ProjectDrawingItem[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await dashboardPreferencesApi.getPreferences();
      setPrefs(result);
    } catch {
      setError('Persönliche Startseite konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const showDrawingCard = useMemo(
    () =>
      Boolean(
        prefs?.cards.some(
          card =>
            card.visible &&
            (card.cardId === 'draw_revisions_workshop_release' ||
              card.cardId === 'draw_measurements_deadlines'),
        ),
      ),
    [prefs],
  );

  useEffect(() => {
    if (!showDrawingCard) return;
    let active = true;
    void projectDrawingsApi
      .getOverview()
      .then(res => {
        if (active) setDrawings(res.drawings);
      })
      .catch(() => {
        if (active) setDrawings(null);
      });
    return () => {
      active = false;
    };
  }, [showDrawingCard]);

  const cardMetaMap = useMemo(
    () => new Map((prefs?.availableCards ?? []).map(c => [c.cardId, c])),
    [prefs],
  );

  const orderedCards = useMemo(
    () => [...(prefs?.cards ?? [])].sort((a, b) => a.order - b.order),
    [prefs],
  );

  const visibleCards = useMemo(
    () => orderedCards.filter(c => c.visible && cardMetaMap.has(c.cardId)),
    [orderedCards, cardMetaMap],
  );

  const persist = async (nextPreset: DashboardPreset, nextCards: DashboardCardLayoutItem[]) => {
    setSaving(true);
    setError(null);
    try {
      const normalized = nextCards.map((c, idx) => ({ ...c, order: idx }));
      const updated = await dashboardPreferencesApi.savePreferences({
        preset: nextPreset,
        cards: normalized,
      });
      setPrefs(updated);
    } catch {
      setError('Änderungen an der Startseite konnten nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  const handlePresetChange = async (nextPreset: DashboardPreset) => {
    setSaving(true);
    setError(null);
    try {
      const updated = await dashboardPreferencesApi.resetPreferences(nextPreset);
      setPrefs(updated);
    } catch {
      setError('Voreinstellung konnte nicht gewechselt werden.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!prefs) return;
    await handlePresetChange(prefs.preset);
  };

  const handleToggleVisible = async (cardId: string) => {
    if (!prefs) return;
    const nextCards = orderedCards.map(c =>
      c.cardId === cardId ? { ...c, visible: !c.visible } : c,
    );
    await persist(prefs.preset, nextCards);
  };

  const handleMove = async (cardId: string, direction: -1 | 1) => {
    if (!prefs) return;
    const idx = orderedCards.findIndex(c => c.cardId === cardId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= orderedCards.length) return;
    const nextCards = [...orderedCards];
    const [moved] = nextCards.splice(idx, 1);
    nextCards.splice(targetIdx, 0, moved);
    await persist(prefs.preset, nextCards);
  };

  const handleKeyReorder = (
    event: React.KeyboardEvent,
    cardId: string,
  ) => {
    if (event.altKey && event.key === 'ArrowUp') {
      event.preventDefault();
      void handleMove(cardId, -1);
    } else if (event.altKey && event.key === 'ArrowDown') {
      event.preventDefault();
      void handleMove(cardId, 1);
    }
  };

  if (loading) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Persönliche Startseite wird geladen …
      </p>
    );
  }

  if (!prefs) {
    return error ? (
      <div role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
        {error}
      </div>
    ) : null;
  }

  return (
    <section aria-label="Persönliche Startseite" className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Persönliche Startseite</CardTitle>
            <CardDescription>
              Voreinstellung: <strong>{PRESET_LABELS[prefs.preset]}</strong> · Karten und Reihenfolge gelten für Ihr Firmenkonto in Browser und Windows-App.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="dashboard-preset-select" className="sr-only">
              Voreinstellung wählen
            </label>
            <select
              id="dashboard-preset-select"
              aria-label="Voreinstellung wählen"
              className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
              value={prefs.preset}
              disabled={saving}
              onChange={e => void handlePresetChange(e.target.value as DashboardPreset)}
            >
              {prefs.availablePresets.map(preset => (
                <option key={preset} value={preset}>
                  {PRESET_LABELS[preset]}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant={editing ? 'default' : 'outline'}
              size="sm"
              onClick={() => setEditing(prev => !prev)}
            >
              <SlidersHorizontal className="mr-1.5 h-4 w-4" />
              {editing ? 'Anpassen beenden' : 'Startseite anpassen'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => void handleReset()}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" />
              Auf Voreinstellung zurücksetzen
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          {editing ? (
            <div className="space-y-2" role="list" aria-label="Karten-Reihenfolge anpassen">
              <p className="text-xs text-muted-foreground">
                Karten ein- oder ausblenden und mit den Pfeil-Schaltflächen oder Alt+Pfeiltasten sortieren.
              </p>
              {orderedCards.map((item, idx) => {
                const meta = cardMetaMap.get(item.cardId);
                if (!meta) return null;
                return (
                  <div
                    key={item.cardId}
                    role="listitem"
                    tabIndex={0}
                    onKeyDown={e => handleKeyReorder(e, item.cardId)}
                    className="flex flex-col gap-2 rounded-lg border p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{meta.title}</span>
                        <Badge variant={item.visible ? 'default' : 'secondary'}>
                          {item.visible ? 'Sichtbar' : 'Ausgeblendet'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{meta.description}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving || idx === 0}
                        aria-label={`${meta.title} nach oben verschieben`}
                        onClick={() => void handleMove(item.cardId, -1)}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving || idx === orderedCards.length - 1}
                        aria-label={`${meta.title} nach unten verschieben`}
                        onClick={() => void handleMove(item.cardId, 1)}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving}
                        aria-label={
                          item.visible
                            ? `${meta.title} ausblenden`
                            : `${meta.title} einblenden`
                        }
                        onClick={() => void handleToggleVisible(item.cardId)}
                      >
                        {item.visible ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : visibleCards.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Alle Karten sind ausgeblendet. Über „Startseite anpassen“ oder „Auf Voreinstellung zurücksetzen“ können Sie Karten wieder einblenden.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visibleCards.map(item => {
                const meta = cardMetaMap.get(item.cardId);
                if (!meta) return null;
                const isDrawingSummary = item.cardId === 'draw_revisions_workshop_release';
                const pendingReview = drawings?.filter(d => d.status === 'IN_REVIEW').length ?? 0;
                const workshopReady =
                  drawings?.filter(d => d.status === 'RELEASED_TO_WORKSHOP').length ?? 0;

                return (
                  <Card key={item.cardId} className="flex flex-col justify-between">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{meta.title}</CardTitle>
                      <CardDescription>{meta.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3 pt-2">
                      {isDrawingSummary && drawings !== null && (
                        <div className="flex flex-wrap gap-2 text-xs">
                          <Badge variant="outline">
                            {drawings.length} aktive Zeichnungen
                          </Badge>
                          <Badge variant="secondary">
                            {pendingReview} in Prüfung
                          </Badge>
                          <Badge variant="default">
                            {workshopReady} Werkstattfreigabe
                          </Badge>
                        </div>
                      )}
                      <div>
                        <Button asChild variant="outline" size="sm">
                          <Link to={meta.route}>Bereich öffnen</Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
