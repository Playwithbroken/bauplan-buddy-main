import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  projectDrawingsApi,
  type ProjectDrawingItem,
  type ProjectDrawingsResponse,
  type ProjectDrawingStatus,
} from '@/services/api/projectDrawings.api';

const STATUS_LABELS: Record<ProjectDrawingStatus, string> = {
  DRAFT: 'Entwurf',
  IN_REVIEW: 'In Prüfung',
  APPROVED: 'Freigegeben',
  RELEASED_TO_WORKSHOP: 'Werkstattfreigabe',
  SUPERSEDED: 'Überholt',
};

const STATUS_VARIANTS: Record<
  ProjectDrawingStatus,
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  DRAFT: 'secondary',
  IN_REVIEW: 'outline',
  APPROVED: 'default',
  RELEASED_TO_WORKSHOP: 'default',
  SUPERSEDED: 'secondary',
};

function formatDateDe(iso: string | null): string {
  if (!iso) return '—';
  const datePart = iso.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return datePart;
  return new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(parsed);
}

export interface CentralProjectDrawingsProps {
  projectId: string;
}

export default function CentralProjectDrawings({ projectId }: CentralProjectDrawingsProps) {
  const [data, setData] = useState<ProjectDrawingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ACTIVE');
  const [savingId, setSavingId] = useState<string | null>(null);

  // New drawing form state
  const [showForm, setShowForm] = useState(false);
  const [drawingNumber, setDrawingNumber] = useState('');
  const [title, setTitle] = useState('');
  const [revision, setRevision] = useState('A');
  const [sectionId, setSectionId] = useState('');
  const [measurementDate, setMeasurementDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [reviewerUserId, setReviewerUserId] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await projectDrawingsApi.getProjectDrawings(projectId);
      setData(result);
    } catch {
      setError('Technische Zeichnungen konnten nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredDrawings = useMemo(() => {
    const items = data?.drawings ?? [];
    return items.filter(item => {
      if (sectionFilter === 'NONE' && item.sectionId !== null) return false;
      if (sectionFilter !== 'ALL' && sectionFilter !== 'NONE' && item.sectionId !== sectionFilter) {
        return false;
      }
      if (statusFilter === 'ACTIVE' && item.status === 'SUPERSEDED') return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'ACTIVE' && item.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [data, sectionFilter, statusFilter]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!drawingNumber.trim() || !title.trim() || !revision.trim()) {
      setFormError('Zeichnungsnummer, Bezeichnung und Revision sind erforderlich.');
      return;
    }
    setSubmitting(true);
    try {
      await projectDrawingsApi.createDrawing(projectId, {
        drawingNumber: drawingNumber.trim(),
        title: title.trim(),
        revision: revision.trim(),
        sectionId: sectionId || null,
        measurementDate: measurementDate || null,
        dueDate: dueDate || null,
        reviewerUserId: reviewerUserId || null,
        notes: notes.trim() || null,
      });
      setDrawingNumber('');
      setTitle('');
      setRevision('A');
      setSectionId('');
      setMeasurementDate('');
      setDueDate('');
      setReviewerUserId('');
      setNotes('');
      setShowForm(false);
      await load();
    } catch {
      setFormError('Zeichnung konnte nicht angelegt werden (evtl. doppelte Nummer/Revision).');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (drawing: ProjectDrawingItem, nextStatus: ProjectDrawingStatus) => {
    setSavingId(drawing.id);
    setError(null);
    try {
      await projectDrawingsApi.updateDrawing(projectId, drawing.id, {
        version: drawing.version,
        status: nextStatus,
      });
      await load();
    } catch {
      setError('Statusänderung fehlgeschlagen. Bitte Stand neu laden und erneut versuchen.');
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return (
      <p role="status" className="py-4 text-sm text-muted-foreground">
        Zeichnungsstand wird geladen …
      </p>
    );
  }

  if (error && !data) {
    return (
      <div role="alert" className="space-y-3 rounded-lg border border-destructive/40 p-4">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          Erneut laden
        </Button>
      </div>
    );
  }

  const sections = data?.sections ?? [];
  const reviewers = data?.reviewers ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Technische Zeichnung &amp; Werkstattfreigabe</CardTitle>
            <CardDescription>
              Zeichnungsnummern, Revisionen, Aufmaß- und Zeichnungstermine, Prüfung sowie Übergabe an die Werkstatt je Bauabschnitt.
            </CardDescription>
          </div>
          {data?.canEdit && (
            <Button size="sm" onClick={() => setShowForm(prev => !prev)}>
              {showForm ? 'Formular schließen' : 'Neue Zeichnung / Revision'}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          {showForm && data?.canEdit && (
            <form onSubmit={handleCreate} className="space-y-3 rounded-lg border bg-muted/20 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="drawing-number">Zeichnungsnummer *</Label>
                  <Input
                    id="drawing-number"
                    placeholder="z. B. Z-101"
                    value={drawingNumber}
                    onChange={e => setDrawingNumber(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawing-revision">Revision *</Label>
                  <Input
                    id="drawing-revision"
                    placeholder="z. B. A oder 01"
                    value={revision}
                    onChange={e => setRevision(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawing-section">Bauabschnitt</Label>
                  <select
                    id="drawing-section"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={sectionId}
                    onChange={e => setSectionId(e.target.value)}
                  >
                    <option value="">Ohne Bauabschnitt</option>
                    {sections.map(sec => (
                      <option key={sec.id} value={sec.id}>
                        {sec.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-3">
                  <Label htmlFor="drawing-title">Bezeichnung *</Label>
                  <Input
                    id="drawing-title"
                    placeholder="z. B. Geländer Achse A–D, Feuerverzinkung"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawing-measurement-date">Aufmaßtermin</Label>
                  <Input
                    id="drawing-measurement-date"
                    type="date"
                    value={measurementDate}
                    onChange={e => setMeasurementDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawing-due-date">Zeichnungstermin</Label>
                  <Input
                    id="drawing-due-date"
                    type="date"
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawing-reviewer">Prüfer</Label>
                  <select
                    id="drawing-reviewer"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={reviewerUserId}
                    onChange={e => setReviewerUserId(e.target.value)}
                  >
                    <option value="">Noch nicht festgelegt</option>
                    {reviewers.map(rev => (
                      <option key={rev.id} value={rev.id}>
                        {rev.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="drawing-notes">Hinweise / Änderungen</Label>
                <Textarea
                  id="drawing-notes"
                  rows={2}
                  placeholder="Prüfhinweise, Oberflächenvorgaben oder Revisionsgrund"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                />
              </div>

              {formError && (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowForm(false)}>
                  Abbrechen
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? 'Wird angelegt …' : 'Zeichnung anlegen'}
                </Button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap gap-3">
            <div className="space-y-1">
              <Label htmlFor="drawing-filter-section" className="text-xs">
                Bauabschnitt filtern
              </Label>
              <select
                id="drawing-filter-section"
                className="flex h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={sectionFilter}
                onChange={e => setSectionFilter(e.target.value)}
              >
                <option value="ALL">Alle Bauabschnitte</option>
                <option value="NONE">Ohne Bauabschnitt</option>
                {sections.map(sec => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="drawing-filter-status" className="text-xs">
                Freigabestand
              </Label>
              <select
                id="drawing-filter-status"
                className="flex h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
              >
                <option value="ACTIVE">Aktuelle Stände (ohne Überholt)</option>
                <option value="ALL">Alle Stände</option>
                <option value="DRAFT">Entwurf</option>
                <option value="IN_REVIEW">In Prüfung</option>
                <option value="APPROVED">Freigegeben</option>
                <option value="RELEASED_TO_WORKSHOP">Werkstattfreigabe</option>
                <option value="SUPERSEDED">Überholt</option>
              </select>
            </div>
          </div>

          {filteredDrawings.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Keine Zeichnungen für den gewählten Filter vorhanden.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredDrawings.map(drawing => {
                const busy = savingId === drawing.id;
                return (
                  <div
                    key={drawing.id}
                    className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold">
                          {drawing.drawingNumber} · Rev. {drawing.revision}
                        </span>
                        <Badge variant={STATUS_VARIANTS[drawing.status]}>
                          {STATUS_LABELS[drawing.status]}
                        </Badge>
                        {drawing.sectionName && (
                          <Badge variant="outline">{drawing.sectionName}</Badge>
                        )}
                      </div>
                      <p className="text-sm font-medium">{drawing.title}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>Aufmaß: {formatDateDe(drawing.measurementDate)}</span>
                        <span>Zeichnungstermin: {formatDateDe(drawing.dueDate)}</span>
                        {drawing.authorName && <span>Ersteller: {drawing.authorName}</span>}
                        {drawing.reviewerName && <span>Prüfer: {drawing.reviewerName}</span>}
                        {drawing.reviewedAt && (
                          <span>Geprüft: {formatDateDe(drawing.reviewedAt)}</span>
                        )}
                        {drawing.releasedToWorkshopAt && (
                          <span>
                            Werkstattfreigabe: {formatDateDe(drawing.releasedToWorkshopAt)}
                            {drawing.releasedByName ? ` (${drawing.releasedByName})` : ''}
                          </span>
                        )}
                      </div>
                      {drawing.notes && (
                        <p className="text-xs text-muted-foreground">{drawing.notes}</p>
                      )}
                    </div>

                    {data?.canEdit && (
                      <div className="flex flex-wrap gap-2">
                        {drawing.status === 'DRAFT' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void handleStatusChange(drawing, 'IN_REVIEW')}
                          >
                            Zur Prüfung vorlegen
                          </Button>
                        )}
                        {drawing.status === 'IN_REVIEW' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => void handleStatusChange(drawing, 'DRAFT')}
                            >
                              Zurück zu Entwurf
                            </Button>
                            {data.canApprove && (
                              <Button
                                size="sm"
                                disabled={busy}
                                onClick={() => void handleStatusChange(drawing, 'APPROVED')}
                              >
                                Prüfung freigeben
                              </Button>
                            )}
                          </>
                        )}
                        {drawing.status === 'APPROVED' && data.canApprove && (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              void handleStatusChange(drawing, 'RELEASED_TO_WORKSHOP')
                            }
                          >
                            An Werkstatt übergeben
                          </Button>
                        )}
                        {drawing.status !== 'SUPERSEDED' && data.canApprove && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void handleStatusChange(drawing, 'SUPERSEDED')}
                          >
                            Überholt
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
