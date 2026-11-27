import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getManagementEvidence, type ManagementEvidence, type ManagementEvidenceKind } from '@/services/api/managementReportApi';
import { formatReportMoney } from '@/domain/reportMoney';
import { ManagementDocumentDialog } from './ManagementDocumentDialog';
import { managementDueBuckets, type ManagementDueBucket } from '@/domain/managementDue';
import { InvoicePaymentsDialog } from '@/components/invoice/InvoicePaymentsDialog';

const titles = { billed: 'Fakturierte Rechnungen', costs: 'Freigegebene Eingangsrechnungen', open: 'Aktuell offene Kundenrechnungen', supplier_open: 'Aktuell offene Lieferantenrechnungen' };
const statusLabels: Record<string, string> = { SENT: 'Versendet', OVERDUE: 'Offen', PAID: 'Bezahlt', APPROVED: 'Freigegeben', CANCELLED: 'Storniert', CANCELLATION_BOOKED: 'Stornobuchung', PARTIAL_CANCELLATION_BOOKED: 'Teilstorno', ADVANCE_TRANSFERRED: 'Übernahme in Schlussrechnung' };
const date = (value: string) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'));

export function ManagementEvidencePanel({ organizationId, year, month, kind, dueBucket, projectId, expectedAmount, expectedCount, onClose, onRefreshOverview }: {
  organizationId: string; year: number; month?: number; kind: ManagementEvidenceKind; dueBucket?: ManagementDueBucket; projectId?: string;
  expectedAmount?: string; expectedCount?: number; onClose?: () => void; onRefreshOverview?: () => void;
}) {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<ManagementEvidence | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<ManagementEvidence['rows'][number] | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<ManagementEvidence['rows'][number] | null>(null);
  const open = kind === 'open' || kind === 'supplier_open';
  const supplier = kind === 'costs' || kind === 'supplier_open';
  useEffect(() => {
    let active = true; const controller = new AbortController();
    setData(null); setError(false); setSelected(null);
    const query = { year, month: open ? undefined : month, kind, ...(dueBucket ? { dueBucket } : {}), page };
    const request = projectId ? getManagementEvidence(query, { signal: controller.signal }, projectId)
      : getManagementEvidence(query, { signal: controller.signal });
    void request
      .then(next => {
        if (!active) return;
        if (next.organizationId !== organizationId) { setError(true); return; }
        // Status changes can shrink the list while the user is on a later page.
        if (page > 0 && page * next.pageSize >= next.totalCount) { setPage(0); return; }
        setData(next);
      })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; controller.abort(); };
  }, [organizationId, year, month, kind, open, dueBucket, projectId, page, revision]);
  const reload = () => { setPage(0); setRevision(value => value + 1); };
  return <Card aria-label="Belegnachweis">
    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
      <div className="space-y-2"><CardTitle className="text-lg">Belegnachweis · {titles[kind]}</CardTitle><p className="text-sm text-muted-foreground">{open ? 'Aktueller offener Bestand, unabhängig vom gewählten Jahr und Monat.' : `${month ? `${String(month).padStart(2, '0')}/` : ''}${year} · ${kind==='billed'?'Rechnungen nach Rechnungsdatum, Stornos nach Buchungsdatum.':'Zuordnung nach Rechnungsdatum.'}`}</p>{dueBucket ? <p className="text-sm font-medium">{managementDueBuckets.find(row => row.key === dueBucket)?.label}</p> : null}</div>
      {onClose && <Button variant="ghost" size="sm" onClick={onClose}>Belegnachweis schließen</Button>}
    </CardHeader>
    <CardContent className="space-y-4">
      {error ? <div role="alert" className="space-y-3"><p className="text-sm">Belegnachweis konnte nicht geladen werden.</p><Button variant="outline" onClick={reload}>Erneut laden</Button></div> : !data ? <p role="status" className="text-sm">Belege werden geladen…</p> : <>
        {onRefreshOverview && (data.totalAmount !== expectedAmount || data.totalCount !== expectedCount) ? <div role="status" className="rounded-lg border border-amber-600/40 bg-amber-500/10 p-3 text-sm"><p>Der Belegbestand hat sich gegenüber der Übersicht verändert. Diese Liste zeigt den neu geladenen Stand.</p><Button className="mt-3" variant="outline" onClick={onRefreshOverview}>Übersicht aktualisieren</Button></div> : null}
        <div className="flex flex-wrap items-baseline justify-between gap-3"><p className="text-sm">{data.totalCount} {data.totalCount === 1 ? 'Beleg' : 'Belege'} · {kind === 'supplier_open' ? 'Belegwert netto' : `Gesamtsumme ${data.basis === 'gross' ? 'brutto' : 'netto'}`}</p><p className="text-xl font-semibold tabular-nums">{formatReportMoney(data.totalAmount)}</p></div>
        <p className="text-xs text-muted-foreground">Stand: {new Date(data.generatedAt).toLocaleString('de-DE')}. Belege können sich nachträglich ändern.</p>
        {data.rows.length ? <div className="max-h-96 overflow-auto rounded-lg border" tabIndex={0} role="region" aria-label="Rechnungsbelege, bei Bedarf seitlich oder nach unten scrollen"><table className="w-full min-w-[700px] text-sm"><caption className="sr-only">{titles[kind]} · Beträge in Euro {data.basis === 'gross' ? 'brutto' : 'netto'}</caption><thead className="sticky top-0 bg-card"><tr className="border-b"><th className="p-3 text-left">Beleg / Rechnungsnr.</th><th className="p-3 text-left">{supplier ? 'Lieferant' : 'Kunde'}</th><th className="p-3 text-left">Datum</th><th className="p-3 text-left">Fällig</th><th className="p-3 text-left">Status</th><th className="p-3 text-right">Betrag {data.basis === 'gross' ? 'brutto' : 'netto'}</th></tr></thead><tbody>{data.rows.map(row => <tr key={row.id} className="border-b last:border-0"><th scope="row" className="p-3 text-left font-medium">{(row.status==='CANCELLATION_BOOKED'||row.status==='PARTIAL_CANCELLATION_BOOKED'||row.status==='ADVANCE_TRANSFERRED')?<span className="break-words">{row.number}</span>:<button type="button" aria-label={`Beleg öffnen: ${row.number}`} onClick={() => setSelected(row)} className="min-h-11 break-words rounded text-left underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{row.number}</button>}{row.reference && row.reference !== row.number ? <span className="mt-1 block text-xs font-normal text-muted-foreground">Rechnungsnr.: {row.reference}</span> : null}</th><td className="max-w-56 break-words p-3">{row.partnerName}</td><td className="whitespace-nowrap p-3">{date(row.date)}</td><td className="whitespace-nowrap p-3">{date(row.dueDate)}</td><td className="p-3">{open && row.dueDate < data.asOfDate ? 'Überfällig' : statusLabels[row.status]}</td><td className="whitespace-nowrap p-3 text-right tabular-nums">{formatReportMoney(row.amount)}</td></tr>)}</tbody></table></div> : <p className="rounded-lg border p-4 text-sm">Keine Belege auf dieser Seite.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Seite {page + 1} von {Math.max(1, Math.ceil(data.totalCount / data.pageSize))} · Die Gesamtsumme umfasst alle Seiten.</p><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(value => value - 1)}>Zurück</Button><Button variant="outline" size="sm" disabled={(page + 1) * data.pageSize >= data.totalCount} onClick={() => setPage(value => value + 1)}>Weiter</Button><Button variant="ghost" size="sm" onClick={reload}>Neu laden</Button></div></div>
      </>}
    </CardContent>
    {selected && data ? <ManagementDocumentDialog key={selected.id} organizationId={organizationId} type={supplier ? 'supplier_invoice' : 'invoice'} id={selected.id} number={selected.number} expectedAmount={selected.amount} expectedStatus={selected.status} expectedDueDate={selected.dueDate} outstanding={kind === 'open'} basis={data.basis} onClose={() => setSelected(null)} onRefresh={reload} onPayments={supplier ? undefined : () => { setPaymentInvoice(selected); setSelected(null); }} /> : null}
    {paymentInvoice ? <InvoicePaymentsDialog key={`${organizationId}:${paymentInvoice.id}`} organizationId={organizationId} invoiceId={paymentInvoice.id} number={paymentInvoice.number} onClose={() => { setPaymentInvoice(null); reload(); onRefreshOverview?.(); }} onChanged={reload} /> : null}
  </Card>;
}
