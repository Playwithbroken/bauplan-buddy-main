import { useEffect, useId, useRef, useState } from 'react';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFormChanges } from '@/hooks/useFormChanges';
import type { DirectInvoiceOptions, DocumentInboxInvoiceExtraction, DocumentInboxMatchProposal } from '@/services/api/procurement.api';

type Props = {
  itemId: string; label: string; sha256: string; extraction: DocumentInboxInvoiceExtraction['extraction'];
  projectMatches?: DocumentInboxMatchProposal['projectMatches']; onClose: () => void; onCreated: () => void | Promise<void>;
};

const editableAmount = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) ? String(value).replace('.', ',') : '';

export default function DirectSupplierInvoiceDialog({ itemId, label, sha256, extraction, projectMatches = [], onClose, onCreated }: Props) {
  const [options, setOptions] = useState<DirectInvoiceOptions | null>(null);
  const [error, setError] = useState<'options' | 'save' | null>(null);
  const [loadingRevision, setLoadingRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const active = useRef(true);
  const saving = useRef(false);
  const formId = useId();
  const [fields, setFields] = useState(() => ({
    supplierId: '', projectId: '', assignmentReason: '', invoiceNumber: extraction.invoiceNumber ?? '',
    invoiceDate: extraction.invoiceDate ?? '', dueDate: extraction.dueDate ?? '', currency: extraction.currency ?? '',
    netAmount: editableAmount(extraction.netAmount), taxRate: editableAmount(extraction.taxRate),
    taxTreatment: 'STANDARD' as 'STANDARD' | 'REVERSE_CHARGE_13B', taxEvidence: '', confirmed: false,
  }));
  const { dirty } = useFormChanges(fields);
  const field = (key: keyof typeof fields, value: (typeof fields)[typeof key]) => {
    setFields(current => ({ ...current, [key]: value, confirmed: key === 'confirmed' ? value as boolean : false }));
  };
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    const request = new AbortController();
    void import('@/services/api/procurement.api').then(({ procurementApi }) => procurementApi.getDirectInvoiceOptions({ signal: request.signal })).then(
      data => { if (!request.signal.aborted) setOptions(data); },
      () => { if (!request.signal.aborted) setError('options'); },
    );
    return () => request.abort();
  }, [loadingRevision]);

  const net = /^(0|[1-9]\d{0,11})(?:[,.](\d{1,2}))?$/.exec(fields.netAmount.trim());
  const projectReferences = extraction.projectReferences ?? projectMatches.map(match => match.reference);
  const matchIds = new Set(projectMatches.flatMap(match => match.project ? [match.project.id] : []));
  const conflicting = matchIds.size > 1 || projectMatches.some(match => match.ambiguous);
  const unresolved = projectReferences.some(reference => !projectMatches.some(match => match.reference === reference && match.project));
  const suggestion = !conflicting && !unresolved && matchIds.size === 1
    ? options?.projects.find(project => matchIds.has(project.id)) : undefined;
  const taxRate = fields.taxRate.trim().replace(',', '.');
  const validTax = /^(?:0|[1-9]\d?)(?:\.\d{1,3})?$/.test(taxRate)
    && (fields.taxTreatment === 'STANDARD' ? Number(taxRate) > 0 : Number(taxRate) === 0 && fields.taxEvidence.trim().length >= 3);
  const canSave = options && !!fields.supplierId && !!fields.projectId && fields.assignmentReason.trim().length >= 5
    && fields.invoiceNumber.trim() && fields.invoiceDate && fields.dueDate >= fields.invoiceDate && /^[A-Z]{3}$/.test(fields.currency)
    && net && /[1-9]/.test(net[0]) && validTax && fields.confirmed && !busy && !submitted;
  const submit = async () => {
    if (!canSave || saving.current || !net) return;
    saving.current = true;
    setBusy(true); setSubmitted(true); setError(null);
    try {
      const { procurementApi } = await import('@/services/api/procurement.api');
      if (!active.current) return;
      const { confirmed: _confirmed, ...values } = fields;
      await procurementApi.createDirectInvoice(itemId, {
        ...values, expectedSha256: sha256, invoiceNumber: values.invoiceNumber.trim(), assignmentReason: values.assignmentReason.trim(),
        netAmount: `${net[1]}.${(net[2] ?? '').padEnd(2, '0')}`, taxRate,
      });
      if (active.current) await onCreated();
    } catch { if (active.current) setError('save'); }
    finally { saving.current = false; if (active.current) setBusy(false); }
  };

  const selectClass = 'h-10 w-full min-w-0 rounded-md border bg-background px-2';
  return <DocumentDialog open title="Rechnung ohne Bestellung" description={label}
    onOpenChange={open => { if (!open && !saving.current) onClose(); }} busy={busy} dirty={dirty && !submitted} cancelLabel="Schließen"
    footer={<Button type="submit" form={formId} disabled={!canSave}>Zur Prüfung übernehmen</Button>}>
    <form id={formId} className="dialog-container min-w-0 space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
      {!options && !error && <p role="status" className="text-sm">Lieferanten und Bauvorhaben werden geladen …</p>}
      {error === 'options' && <div role="alert" className="space-y-2 text-sm"><p>Die Auswahl konnte nicht geladen werden.</p>
        <Button type="button" variant="outline" onClick={() => { setError(null); setLoadingRevision(value => value + 1); }}>Erneut laden</Button></div>}
      {error === 'save' && <p role="alert" className="text-sm">Die Übernahme wurde nicht bestätigt. Bitte schließe das Fenster und prüfe den aktuellen Stand im Belegeingang.</p>}
      {options && <fieldset disabled={busy || submitted} className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
        <label className="min-w-0 space-y-1 text-sm">Lieferant
          <select aria-label="Lieferant" className={selectClass} value={fields.supplierId} onChange={event => field('supplierId', event.target.value)}>
            <option value="">Lieferant auswählen</option>{options.suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.code} · {supplier.name}</option>)}
          </select>
          {extraction.supplierName && <span className="text-xs text-muted-foreground">Ausgelesen {extraction.supplierName}</span>}
        </label>
        <label className="min-w-0 space-y-1 text-sm">Bauvorhaben
          <select aria-label="Bauvorhaben" className={selectClass} value={fields.projectId} onChange={event => field('projectId', event.target.value)}>
            <option value="">Bauvorhaben auswählen</option>{options.projects.map(project => <option key={project.id} value={project.id}>{project.number} · {project.name}</option>)}
          </select>
        </label>
        {projectReferences.length > 0 && <div className="min-w-0 space-y-2 rounded-md border bg-muted/30 p-3 text-sm [overflow-wrap:anywhere] dialog-sm:col-span-2">
          <p className="text-xs text-muted-foreground">Bauvorhaben im Beleg · {projectReferences.join(' · ')}</p>
          {suggestion ? <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{suggestion.number} · {suggestion.name}</p>
            {fields.projectId === suggestion.id ? <p className="text-xs text-muted-foreground">Vorschlag ausgewählt</p>
              : <Button type="button" size="sm" variant="outline" onClick={() => field('projectId', suggestion.id)}>Vorschlag übernehmen</Button>}
          </div> : <p>{conflicting ? 'Kein eindeutiges Bauvorhaben. Bitte wähle das passende anhand des Originals.'
            : !unresolved && matchIds.size === 1 ? 'Das erkannte Bauvorhaben ist für diese Zuordnung nicht verfügbar.'
              : 'Bitte prüfe die Angabe am Original und wähle das Bauvorhaben.'}</p>}
        </div>}
        <label className="min-w-0 space-y-1 text-sm dialog-sm:col-span-2">Lieferanten-Rechnungsnummer<Input value={fields.invoiceNumber} maxLength={120} onChange={event => field('invoiceNumber', event.target.value)} required /></label>
        <label className="min-w-0 space-y-1 text-sm">Rechnungsdatum<Input type="date" value={fields.invoiceDate} onChange={event => field('invoiceDate', event.target.value)} required /></label>
        <label className="min-w-0 space-y-1 text-sm">Fälligkeit<Input type="date" min={fields.invoiceDate} value={fields.dueDate} onChange={event => field('dueDate', event.target.value)} required /></label>
        <label className="min-w-0 space-y-1 text-sm">Nettobetrag<Input inputMode="decimal" maxLength={15} value={fields.netAmount} onChange={event => field('netAmount', event.target.value)} required /></label>
        <label className="min-w-0 space-y-1 text-sm">Währung<Input maxLength={3} value={fields.currency} onChange={event => field('currency', event.target.value.toUpperCase())} required /></label>
        <label className="min-w-0 space-y-1 text-sm">Steuerbehandlung
          <select aria-label="Steuerbehandlung" className={selectClass} value={fields.taxTreatment} onChange={event => field('taxTreatment', event.target.value)}>
            <option value="STANDARD">Mit Umsatzsteuer</option><option value="REVERSE_CHARGE_13B">§ 13b UStG</option>
          </select>
        </label>
        <label className="min-w-0 space-y-1 text-sm">Steuersatz (%)<Input inputMode="decimal" maxLength={6} value={fields.taxRate} onChange={event => field('taxRate', event.target.value)} required /></label>
        {fields.taxTreatment === 'REVERSE_CHARGE_13B' && <label className="min-w-0 space-y-1 text-sm dialog-sm:col-span-2">Nachweis für § 13b<Input maxLength={500} value={fields.taxEvidence} onChange={event => field('taxEvidence', event.target.value)} required /></label>}
        <label className="min-w-0 space-y-1 text-sm dialog-sm:col-span-2">Grund für die direkte Zuordnung<Input maxLength={240} value={fields.assignmentReason} onChange={event => field('assignmentReason', event.target.value)} required /></label>
        <label className="flex items-start gap-2 text-sm dialog-sm:col-span-2"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={fields.confirmed}
          onChange={event => field('confirmed', event.target.checked)} />Ich habe die Angaben am Original geprüft und bestätige die Zuordnung ohne Bestellung.</label>
      </fieldset>}
    </form>
  </DocumentDialog>;
}
