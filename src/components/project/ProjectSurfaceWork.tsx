import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ProjectSection } from '@/services/api/projectTasks.api';
import { importSurfaceWork, previewSurfaceWork, surfaceWorkLabels, type SurfaceSource, type SurfaceStep } from '@/services/api/projectSurfaceWork.api';

export default function ProjectSurfaceWork({ projectId, organizationId, viewerId, sections, onSaved, onClose }: {
  projectId: string;
  organizationId: string;
  viewerId: string;
  sections: ProjectSection[];
  onSaved: (count: number) => Promise<void>;
  onClose: () => void;
}) {
  const [sectionId, setSectionId] = useState(sections[0]?.id ?? '');
  const [kind, setKind] = useState<'QUOTE' | 'LV'>('QUOTE');
  const [lv, setLv] = useState<Extract<SurfaceSource, { kind: 'LV' }> | null>(null);
  const [reference, setReference] = useState('');
  const [quoteId, setQuoteId] = useState('');
  const [versions, setVersions] = useState<Awaited<ReturnType<typeof previewSurfaceWork>>['versions']>([]);
  const [review, setReview] = useState<{ source: SurfaceSource; data: Awaited<ReturnType<typeof previewSurfaceWork>> } | null>(null);
  const [selected, setSelected] = useState<Record<string, SurfaceStep>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const section = sections.find(item => item.id === sectionId);
  const reset = () => { setReview(null); setSelected({}); setMessage(''); };

  async function run(action: (signal: AbortSignal) => Promise<void>, error: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage('');
    try { await action(controller.signal); }
    catch { if (!controller.signal.aborted) setMessage(error); }
    finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function readFile(file: File, signal: AbortSignal) {
    const { parseCustomerTenderInput } = await import('@/domain/calculationTenderImport');
    const result = await parseCustomerTenderInput({ file });
    if (signal.aborted) return;
    const rows = result.document.items.filter(item => item.type !== 'note').map(item => ({
      position: item.ordinal, title: item.title, description: item.description, optional: item.type === 'optional' || item.confidence === 'low',
    }));
    if (!rows.length || rows.length > 500 || new Blob([JSON.stringify(rows)]).size > 1_900_000) throw new Error('Ungültiger Umfang');
    setReference(result.document.lvNumber || file.name);
    setLv({ kind: 'LV', reference: '', label: file.name, rows });
    if (result.requiresOcrOrManualCheck || result.warnings.length) setMessage('Das LV enthält unsichere Angaben. Fundstellen bitte am Original prüfen.');
  }

  const steps = Object.values(selected);
  return <section className="space-y-3 rounded-md border p-3" aria-label="Oberflächenarbeiten übernehmen">
    <h4 className="font-semibold">Oberflächenarbeiten übernehmen</h4>
    <fieldset disabled={busy} className="space-y-3">
      <div className="grid gap-3 dialog-sm:grid-cols-2">
        <label className="text-sm">Bauabschnitt<select className="block h-10 w-full rounded-md border bg-background px-2" value={sectionId} onChange={event => { setSectionId(event.target.value); reset(); }}>
          {sections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label className="text-sm">Quelle<select className="block h-10 w-full rounded-md border bg-background px-2" value={kind} onChange={event => { setKind(event.target.value === 'LV' ? 'LV' : 'QUOTE'); reset(); }}>
          <option value="QUOTE">Projektangebot</option><option value="LV">LV-Datei</option>
        </select></label>
      </div>
      {kind === 'LV' && <div className="space-y-2">
        <label className="text-sm">LV-Datei wählen<Input type="file" accept=".pdf,.x83,.x84,.d83,.xml,.xlsx,.xls,.csv,.txt" onChange={event => {
          const file = event.target.files?.[0]; event.target.value = '';
          if (file) { reset(); setLv(null); void run(signal => readFile(file, signal), 'LV konnte nicht gelesen werden. Unterstützt werden Dokumente mit bis zu 500 Positionen.'); }
        }} /></label>
        {lv && <label className="text-sm">LV-Kennung<Input maxLength={160} value={reference} onChange={event => { setReference(event.target.value); reset(); }} />
          <span className="text-muted-foreground">Bei einer neuen Fassung dieselbe Kennung verwenden.</span></label>}
      </div>}
      {kind === 'QUOTE' && versions.length > 1 && <label className="text-sm">Angebotsstand<select className="block h-10 w-full rounded-md border bg-background px-2" value={quoteId} onChange={event => { setQuoteId(event.target.value); reset(); }}>
        <option value="">Mit dem Projekt verknüpftes Angebot</option>{versions.slice(1).map(item => <option key={item.id} value={item.id}>{item.number}</option>)}
      </select></label>}
      <Button type="button" variant="outline" disabled={!section || (kind === 'LV' && (!lv || !reference.trim()))} onClick={() => {
        const source: SurfaceSource = kind === 'LV' && lv ? { ...lv, reference } : { kind: 'QUOTE', ...(quoteId ? { quoteId } : {}) };
        reset();
        void run(async signal => {
          const data = await previewSurfaceWork(projectId, sectionId, source, organizationId, viewerId, signal);
          if (signal.aborted) return;
          setReview({ source, data });
          if (source.kind === 'QUOTE') setVersions(data.versions);
        }, 'Vorschau konnte nicht geladen werden. Bauabschnitt, Projektangebot oder LV-Angaben prüfen.');
      }}>Vorschau laden</Button>
      {review && <div className="space-y-3">
        {review.data.candidates.length === 0 && <p className="text-sm">Keine Oberflächenarbeiten in den Positionen erkannt.</p>}
        {review.data.candidates.map(item => {
          const { key, evidence } = item;
          const step = selected[key];
          return <div key={key} className="space-y-2 rounded-md border p-3 text-sm">
            <p className="font-medium">{surfaceWorkLabels[evidence.work]} · Pos. {evidence.position}</p>
            <p className="break-words text-muted-foreground">{evidence.label} · {evidence.kind === 'QUOTE' ? new Date(evidence.revision).toLocaleString('de-DE') : 'Leistungsverzeichnis'}</p>
            <p className="whitespace-pre-wrap break-words">{evidence.excerpt}</p>
            {(evidence.colors.length > 0 || evidence.thicknesses.length > 0) && <p>Angaben in der Position · {[...evidence.colors, ...evidence.thicknesses].join(', ')}</p>}
            {item.state === 'IMPORTED' && <p>Bereits übernommen.</p>}
            {item.state === 'CHANGED' && <><p>Quelle geändert. Bestehende Aufgabe prüfen.</p><p className="whitespace-pre-wrap break-words text-muted-foreground">Bisherige Fundstelle · {item.previous}</p></>}
            {item.state === 'NEW' && <label className="flex items-center gap-2"><input type="checkbox" checked={!!step} onChange={event => {
              if (event.target.checked && section) setSelected(previous => ({ ...previous, [key]: { key, startDate: section.startDate, endDate: section.endDate } }));
              else setSelected(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => id !== key)));
            }} />{item.reviewRequired ? 'Fundstelle und Ausführung geprüft. Als Aufgabe einplanen.' : 'Als Aufgabe einplanen'}</label>}
            {step && <div className="grid gap-2 dialog-sm:grid-cols-2">
              <label>Sollstart<Input type="date" value={step.startDate} onChange={event => setSelected({ ...selected, [key]: { ...step, startDate: event.target.value } })} /></label>
              <label>Sollende<Input type="date" min={step.startDate} value={step.endDate} onChange={event => setSelected({ ...selected, [key]: { ...step, endDate: event.target.value } })} /></label>
            </div>}
          </div>;
        })}
        {review.data.removed.map((item, index) => <p key={index} className="text-sm">Pos. {item.position} · {surfaceWorkLabels[item.work]} · In dieser Fassung nicht mehr erkannt. Bestehende Aufgabe prüfen.</p>)}
        <Button type="button" disabled={!steps.length || steps.length > 100 || steps.some(step => !step.startDate || !step.endDate || step.startDate > step.endDate)} onClick={() => void run(async signal => {
          const result = await importSurfaceWork(projectId, sectionId, review.source, review.data.preview, steps, signal);
          if (!signal.aborted) await onSaved(result.created);
        }, 'Übernahme konnte nicht bestätigt werden. Vorschau neu laden und vorhandene Aufgaben prüfen.')}>Ausgewählte Aufgaben übernehmen</Button>
      </div>}
    </fieldset>
    {busy && <p role="status" className="text-sm">Oberflächenarbeiten werden verarbeitet.</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
    <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Übernahme schließen</Button>
  </section>;
}
