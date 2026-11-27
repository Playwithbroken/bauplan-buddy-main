import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CentralTask, ProjectSection } from '@/services/api/projectTasks.api';
import { getSectionMaterials, saveSectionMaterial, saveSurfaceLogistics, type MaterialAllocation, type SurfaceLogistics } from '@/services/api/projectSectionLogistics.api';

const blank: SurfaceLogistics = { provider: '', plannedDispatch: null, actualDispatch: null, expectedReturn: null, actualReturn: null, totalQuantity: null, returnedQuantity: null, unit: null, partialNote: null };
const dates = { plannedDispatch: 'Geplante Abgabe', actualDispatch: 'Tatsächliche Abgabe', expectedReturn: 'Erwartete Rücklieferung', actualReturn: 'Tatsächlicher Rücklauf' } as const;
const displayQuantity = (value: string | null) => value === null ? 'offen' : value.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('.', ',');
const decimal = (value: string) => value.trim().replace(',', '.');
const amount = /^\d{1,15}(?:\.\d{1,3})?$/;

export default function ProjectSectionLogistics({ projectId, organizationId, viewerId, sections, tasks, today, writable, onSaved, onMaterialsLoaded, onClose }: {
  projectId: string; organizationId: string; viewerId: string; sections: ProjectSection[]; tasks: CentralTask[]; today: string;
  writable: boolean; onSaved: () => Promise<void>; onMaterialsLoaded: (value: Awaited<ReturnType<typeof getSectionMaterials>> | null) => void; onClose: () => void;
}) {
  const [sectionId, setSectionId] = useState(sections[0]?.id ?? '');
  const [report, setReport] = useState<Awaited<ReturnType<typeof getSectionMaterials>> | null>(null);
  const [material, setMaterial] = useState({ lineId: '', version: 0, required: '', received: '0' });
  const [surface, setSurface] = useState<{ taskId: string; version: number; plan: SurfaceLogistics } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);

  const load = (signal: AbortSignal) => getSectionMaterials(projectId, organizationId, viewerId, signal);
  useEffect(() => {
    const controller = new AbortController();
    void getSectionMaterials(projectId, organizationId, viewerId, controller.signal).then(value => {
      if (!controller.signal.aborted && !request.current) { setReport(value); onMaterialsLoaded(value); }
    }).catch(() => { if (!controller.signal.aborted && !request.current) setNotice('Materialstand konnte nicht geladen werden.'); });
    return () => { controller.abort(); request.current?.abort(); };
  }, [projectId, organizationId, viewerId, onMaterialsLoaded]);

  async function run(action: (signal: AbortSignal) => Promise<void>, error: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setNotice('');
    try { await action(controller.signal); }
    catch { if (!controller.signal.aborted) setNotice(error); }
    finally { request.current = null; if (!controller.signal.aborted) setBusy(false); }
  }

  const allocations = report?.allocations.filter(row => row.sectionId === sectionId) ?? [];
  const getLine = (id: string) => report?.lines.find(line => line.id === id);
  const line = getLine(material.lineId);
  const resetMaterial = () => setMaterial({ lineId: '', version: 0, required: '', received: '0' });
  const editMaterial = (row: MaterialAllocation) => setMaterial({ lineId: row.orderLineId, version: row.version, required: row.required, received: row.allocatedReceived });
  const valid = !!line && amount.test(decimal(material.required)) && amount.test(decimal(material.received))
    && Number(decimal(material.required)) > 0 && Number(decimal(material.received)) <= Number(decimal(material.required));

  async function saveMaterial(remove: boolean, signal: AbortSignal) {
    const payload = { version: material.version, required: remove ? null : decimal(material.required), received: remove ? null : decimal(material.received) };
    await saveSectionMaterial(projectId, sectionId, material.lineId, payload, signal);
    if (signal.aborted) return;
    resetMaterial();
    setReport(null);
    onMaterialsLoaded(null);
    const value = await load(signal);
    if (!signal.aborted) { setReport(value); onMaterialsLoaded(value); setNotice(remove ? 'Zuordnung entfernt.' : 'Materialzuordnung gespeichert.'); }
  }

  return <section aria-label="Material und Oberflächentermine" className="space-y-3 rounded-md border p-3">
    <h4 className="font-semibold">Material und Oberflächentermine</h4>
    <fieldset disabled={busy} className="space-y-4">
      <label className="block max-w-sm text-sm">Bauabschnitt für Material und Oberfläche<select className="block h-10 w-full rounded-md border bg-background px-2" value={sectionId} onChange={event => { setSectionId(event.target.value); resetMaterial(); setSurface(null); }}>
        {sections.map(section => <option key={section.id} value={section.id}>{section.name}</option>)}
      </select></label>
      <div className="space-y-2">
        <h5 className="font-medium">Material aus Projektbestellungen</h5>
        <Button type="button" variant="outline" onClick={() => void run(async signal => {
          onMaterialsLoaded(null);
          setReport(null);
          const value = await load(signal);
          if (!signal.aborted) { setReport(value); onMaterialsLoaded(value); }
        }, 'Materialstand konnte nicht geladen werden.')}>Materialstand laden</Button>
        {report && <><ul className="space-y-2">{allocations.map(row => {
          const source = getLine(row.orderLineId);
          return <li key={row.orderLineId} className="rounded border p-2 text-sm">
            <p className="break-words font-medium">{source ? `${source.name} · ${source.number}` : 'Bestellposition nicht mehr im Projekt'}</p>
            <p>Bedarf {displayQuantity(row.required)} {source?.unit} · bestellt {displayQuantity(row.ordered)} · eingegangen {displayQuantity(row.received)} · fehlt {displayQuantity(row.missing)}</p>
            {source?.expected && <p>Erwartete Lieferung · {source.expected}</p>}
            {writable && <Button type="button" variant="outline" size="sm" onClick={() => editMaterial(row)}>Zuordnung bearbeiten</Button>}
          </li>;
        })}</ul>
        {writable && <div className="space-y-2">
          <label className="block text-sm">Bestellposition<select className="block h-10 w-full rounded-md border bg-background px-2" value={material.lineId} onChange={event => {
            const lineId = event.target.value;
            const current = allocations.find(row => row.orderLineId === lineId);
            if (current) editMaterial(current); else setMaterial({ lineId, version: 0, required: '', received: '0' });
          }}>
            <option value="">Auswählen</option>{report.lines.filter(item => !['CANCELLED', 'REJECTED'].includes(item.status) || item.id === material.lineId).map(item => <option key={item.id} value={item.id}>{item.number} · {item.name}</option>)}
            {material.lineId && !line && <option value={material.lineId}>Bestellposition nicht verfügbar</option>}
          </select></label>
          {line && <><p className="text-sm">Bestellposition insgesamt · {displayQuantity(line.quantity)} {line.unit}{line.ordered ? ` · Wareneingang ${displayQuantity(line.received)} ${line.unit}` : ' · Bestellung noch offen'}</p>
          <p className="text-sm text-muted-foreground">Die Zuordnung verteilt die vorhandene Bestellmenge und den gebuchten Wareneingang auf die Bauabschnitte.</p>
          <div className="grid gap-2 dialog-sm:grid-cols-2">
            <label className="text-sm">Benötigte Menge im Abschnitt<Input inputMode="decimal" value={material.required} onChange={event => setMaterial({ ...material, required: event.target.value })} /></label>
            <label className="text-sm">Wareneingang für diesen Abschnitt<Input inputMode="decimal" value={material.received} onChange={event => setMaterial({ ...material, received: event.target.value })} /></label>
          </div></>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!valid} onClick={() => void run(signal => saveMaterial(false, signal), 'Zuordnung konnte nicht bestätigt werden. Bestellmenge, Wareneingang und andere Abschnitte prüfen.')}>Materialzuordnung speichern</Button>
            {material.version > 0 && <Button type="button" variant="outline" onClick={() => void run(signal => saveMaterial(true, signal), 'Entfernen konnte nicht bestätigt werden. Materialstand neu laden.')}>Zuordnung entfernen</Button>}
          </div>
        </div>}</>}
      </div>
      <div className="space-y-2">
        <h5 className="font-medium">Oberflächenaufgaben im Bauabschnitt</h5>
        {tasks.filter(task => task.sectionId === sectionId && task.surfaceSource && task.status !== 'CANCELLED').map(task => <div key={task.id} className="space-y-1 rounded border p-2 text-sm">
          <p className="font-medium">{task.title}</p>
          {task.surfaceLogistics && <p>{task.surfaceLogistics.provider && `${task.surfaceLogistics.provider} · `}Abgabe {task.surfaceLogistics.actualDispatch ?? task.surfaceLogistics.plannedDispatch ?? 'offen'} · Rücklauf {task.surfaceLogistics.actualReturn ?? task.surfaceLogistics.expectedReturn ?? 'offen'}{task.surfaceLogistics.totalQuantity ? ` · Teilrückgabe ${displayQuantity(task.surfaceLogistics.returnedQuantity ?? '0')} / ${displayQuantity(task.surfaceLogistics.totalQuantity)}${task.surfaceLogistics.unit ? ` ${task.surfaceLogistics.unit}` : ''}${Number(task.surfaceLogistics.returnedQuantity ?? 0) > 0 && Number(task.surfaceLogistics.returnedQuantity ?? 0) < Number(task.surfaceLogistics.totalQuantity) ? ' (Teilmenge bereit zur Weiterbearbeitung)' : ''}` : ''}{task.surfaceLogistics.partialNote ? ` · ${task.surfaceLogistics.partialNote}` : ''}</p>}
          {writable && <Button type="button" variant="outline" size="sm" onClick={() => setSurface({ taskId: task.id, version: task.version, plan: { ...blank, ...(task.surfaceLogistics ?? {}) } })}>Termine für {task.title} bearbeiten</Button>}
        </div>)}
        {writable && surface && <div className="space-y-2 rounded border p-2">
          <label className="text-sm">Ausführender Betrieb<Input value={surface.plan.provider} maxLength={160} onChange={event => setSurface({ ...surface, plan: { ...surface.plan, provider: event.target.value } })} /></label>
          <div className="grid gap-2 dialog-sm:grid-cols-2">{(Object.keys(dates) as Array<keyof typeof dates>).map(key => <label key={key} className="text-sm">{dates[key]}<Input type="date" max={key.startsWith('actual') ? today : undefined} value={surface.plan[key] ?? ''} onChange={event => setSurface({ ...surface, plan: { ...surface.plan, [key]: event.target.value || null } })} /></label>)}</div>
          <div className="grid gap-2 dialog-sm:grid-cols-3">
            <label className="text-sm">Gesamtmenge (optional)<Input inputMode="decimal" placeholder="z. B. 20" value={surface.plan.totalQuantity ?? ''} onChange={event => setSurface({ ...surface, plan: { ...surface.plan, totalQuantity: event.target.value.trim() ? decimal(event.target.value) : null } })} /></label>
            <label className="text-sm">Bereits zurück (Teilrückgabe)<Input inputMode="decimal" placeholder="z. B. 12" value={surface.plan.returnedQuantity ?? ''} onChange={event => setSurface({ ...surface, plan: { ...surface.plan, returnedQuantity: event.target.value.trim() ? decimal(event.target.value) : null } })} /></label>
            <label className="text-sm">Einheit<Input maxLength={24} placeholder="Stk / m" value={surface.plan.unit ?? ''} onChange={event => setSurface({ ...surface, plan: { ...surface.plan, unit: event.target.value || null } })} /></label>
          </div>
          <label className="text-sm">Hinweis zu fertigen Bauteilen (optional)<Input maxLength={160} placeholder="z. B. Achse A–B bereits verzinkt und bereit zur Montage" value={surface.plan.partialNote ?? ''} onChange={event => setSurface({ ...surface, plan: { ...surface.plan, partialNote: event.target.value || null } })} /></label>
          <Button type="button" onClick={() => void run(async signal => {
            await saveSurfaceLogistics(projectId, surface.taskId, surface.version, surface.plan, signal);
            if (signal.aborted) return;
            setSurface(null); await onSaved();
            if (!signal.aborted) setNotice('Oberflächentermine gespeichert.');
          }, 'Termine konnten nicht bestätigt werden. Reihenfolge der Daten und Aufgabenstand prüfen.')}>Oberflächentermine speichern</Button>
        </div>}
      </div>
    </fieldset>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Material und Termine schließen</Button>
  </section>;
}
