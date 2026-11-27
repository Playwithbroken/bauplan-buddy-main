import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { useAuth } from '@/contexts/AuthContext';
import { formatReportCents, formatReportMoney } from '@/domain/reportMoney';
import { ApiError } from '@/services/apiClient';
import { getPurchaseSections, purchaseCents, savePurchaseSections, type PurchaseSectionReport, type SectionPurchaseInvoice } from '@/services/api/projectPurchaseSections.api';

type Props = { projectId: string; organizationId: string; invoiceId: string; onClose: () => void };
const title = 'Einkaufskosten verteilen';

export default function PurchaseSectionEditor(props: Props) {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated || !user?.id || user.organizationId !== props.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER'].includes(user.role)) {
    return <DocumentDialog open onOpenChange={open => { if (!open) props.onClose(); }} title={title} description="Verteilung des Rechnungsanteils im Bauvorhaben." footer={null}>
      <p role="alert">Für die Zuordnung ist ein aktives Führungskonto dieser Firma erforderlich.</p>
    </DocumentDialog>;
  }
  return <PurchaseSectionLoader key={`${user.id}/${user.role}/${props.invoiceId}`} {...props} viewerId={user.id} />;
}

function PurchaseSectionLoader({ projectId, organizationId, invoiceId, onClose, viewerId }: Props & { viewerId: string }) {
  const [report, setReport] = useState<PurchaseSectionReport | 'error' | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    void getPurchaseSections(projectId, organizationId, viewerId, { signal: request.signal }).then(
      data => { if (!request.signal.aborted) setReport(data); },
      () => { if (!request.signal.aborted) setReport('error'); },
    );
    return () => request.abort();
  }, [projectId, organizationId, viewerId, revision]);
  const reload = () => { setReport(null); setRevision(value => value + 1); };
  const invoice = report && report !== 'error' ? report.invoices.find(row => row.invoiceId === invoiceId) : undefined;
  if (report && report !== 'error' && invoice) {
    return <PurchaseSectionForm projectId={projectId} invoice={invoice} report={report} onClose={onClose} onReload={reload} />;
  }
  return <DocumentDialog open onOpenChange={open => { if (!open) onClose(); }} title={title} description="Verteilung des Rechnungsanteils im Bauvorhaben." footer={null}>
    {report === null ? <p role="status">Freigegebenen Projektanteil laden …</p>
      : report === 'error' ? <div className="space-y-3"><p role="alert">Die Zuordnung konnte nicht geladen werden.</p><Button variant="outline" onClick={reload}>Erneut laden</Button></div>
        : <p role="status">Für diese Rechnung liegt kein freigegebener EUR-Nettoanteil für dieses Bauvorhaben vor.</p>}
  </DocumentDialog>;
}

function PurchaseSectionForm({ projectId, invoice, report, onClose, onReload }: {
  projectId: string; invoice: SectionPurchaseInvoice; report: PurchaseSectionReport; onClose: () => void; onReload: () => void;
}) {
  const initial = () => invoice.splits.map(split => ({ sectionId: split.sectionId, amount: split.net.replace('.', ',') }));
  const [rows, setRows] = useState(initial);
  const [selected, setSelected] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'conflict' | 'invalid' | 'failed' | null>(null);
  const [saved, setSaved] = useState(false);
  const active = useRef<AbortController | null>(null);
  const formId = useId();
  useEffect(() => () => active.current?.abort(), []);

  const names = new Map(report.sections.map(section => [section.id, section.name]));
  const remainingSections = report.sections.filter(section => !rows.some(row => row.sectionId === section.id));
  const amounts = rows.map(row => {
    const match = /^(0|[1-9]\d{0,15})(?:[,.](\d{1,2}))?$/.exec(row.amount.trim());
    const net = match ? `${match[1]}.${(match[2] ?? '').padEnd(2, '0')}` : null;
    return { sectionId: row.sectionId, net: net === '0.00' ? null : net };
  });
  const remaining = purchaseCents(invoice.projectNet) - amounts.reduce((sum, split) => sum + (split.net ? purchaseCents(split.net) : 0n), 0n);
  const changed = JSON.stringify(rows) !== JSON.stringify(initial());
  const editable = report.canWrite && !busy && !saved && error !== 'conflict';
  const valid = remaining >= 0n && amounts.every(split => split.net !== null);
  const canSave = editable && valid && (changed || invoice.needsReview) && reason.trim().length >= 5;

  async function submit() {
    if (!canSave || active.current) return;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    setError(null);
    try {
      await savePurchaseSections(projectId, invoice.invoiceId, {
        basis: invoice.basis, expectedVersion: invoice.version, reason: reason.trim(),
        splits: amounts.flatMap(split => split.net ? [{ sectionId: split.sectionId, net: split.net }] : []),
      }, { signal: request.signal });
      if (!request.signal.aborted) setSaved(true);
    } catch (failure) {
      if (!request.signal.aborted) setError(failure instanceof ApiError && failure.statusCode === 409 ? 'conflict'
        : failure instanceof ApiError && failure.statusCode === 422 ? 'invalid' : 'failed');
    } finally {
      active.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return <DocumentDialog open onOpenChange={open => { if (!open && !active.current) onClose(); }} title={title}
    description={`${invoice.supplierName} · Rechnung ${invoice.supplierInvoiceNumber}`}
    busy={busy} dirty={!saved && (changed || !!reason.trim())} cancelLabel="Schließen" footer={saved || !report.canWrite ? null
      : <Button type="submit" form={formId} disabled={!canSave}>Zuordnung speichern</Button>}>
    <form id={formId} className="space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <dl className="space-y-2 rounded-lg border p-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><dt>Freigegebener Projektanteil netto</dt><dd className="font-semibold tabular-nums">{formatReportMoney(invoice.projectNet)}</dd></div>
        <div className="flex flex-wrap justify-between gap-2"><dt>{remaining < 0n ? 'Zu viel verteilt' : 'Ohne Bauabschnitt'}</dt>
          <dd className="font-semibold tabular-nums">{formatReportCents(remaining < 0n ? -remaining : remaining)}</dd></div>
      </dl>
      {saved && <p role="status" className="text-sm">Zuordnung gespeichert. Die Beträge stehen im Reiter „Bauabschnitte“.</p>}
      {!report.canWrite && <p className="text-sm text-muted-foreground">Das Bauvorhaben ist schreibgeschützt.</p>}
      {invoice.needsReview && !saved && <p role="status" className="text-sm">Der Belegstand hat sich geändert. Bitte bestätige die Verteilung erneut.</p>}
      {error && <div role="alert" className="space-y-2 text-sm"><p>{error === 'conflict' ? 'Der Stand wurde geändert. Lade die aktuelle Zuordnung, bevor du erneut speicherst.'
        : error === 'invalid' ? 'Abschnitt oder Betrag ist nicht mehr verfügbar. Bitte prüfe die Zuordnung.' : 'Das Speichern wurde nicht bestätigt. Bitte prüfe den aktuellen Stand.'}</p>
        <Button type="button" variant="outline" onClick={onReload}>Eingaben verwerfen und neu laden</Button>
      </div>}
      <fieldset disabled={!editable} className="min-w-0 space-y-3">
        {rows.map(row => <div key={row.sectionId} className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 basis-40 space-y-1 break-words text-sm">{names.get(row.sectionId)} · Netto (EUR)
            <Input inputMode="decimal" maxLength={19} value={row.amount}
              onChange={event => setRows(current => current.map(item => item.sectionId === row.sectionId ? { ...item, amount: event.target.value } : item))} />
          </label>
          {report.canWrite && !saved && <Button type="button" variant="ghost" aria-label={`Abschnitt ${names.get(row.sectionId)} entfernen`}
            onClick={() => setRows(current => current.filter(item => item.sectionId !== row.sectionId))}>Entfernen</Button>}
        </div>)}
        {report.canWrite && !saved && <>
          {remainingSections.length > 0 && rows.length < 100 && <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 basis-40 space-y-1 text-sm">Bauabschnitt
              <select className="h-10 w-full min-w-0 rounded-md border bg-background px-2" value={selected} onChange={event => setSelected(event.target.value)}>
                <option value="">Abschnitt auswählen</option>
                {remainingSections.map(section => <option key={section.id} value={section.id}>{section.name}</option>)}
              </select>
            </label>
            <Button type="button" variant="outline" disabled={!selected} onClick={() => { setRows(current => [...current, { sectionId: selected, amount: '' }]); setSelected(''); }}>Hinzufügen</Button>
          </div>}
          {!report.sections.length && <p className="text-sm">Lege zuerst im Projekt einen Bauabschnitt an.</p>}
          {(rows.length > 0 || changed || invoice.needsReview) && <label className="block space-y-1 text-sm">Grund für die Zuordnung
            <Input maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
          </label>}
        </>}
      </fieldset>
    </form>
  </DocumentDialog>;
}
