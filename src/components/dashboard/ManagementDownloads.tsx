import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AccountingHandoverPanel } from './AccountingHandoverPanel';
import { downloadManagementInvoices, type ManagementBankPaymentTotals, type ManagementReport, type ManagementTotals } from '@/services/api/managementReportApi';

type Props = {
  report: ManagementReport;
  periodLabel: string;
  month?: number;
  selected: ManagementTotals;
  previous: ManagementTotals;
  bank: ManagementBankPaymentTotals | null;
};

export function ManagementDownloads(props: Props) {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<'pdf' | 'csv' | null>(null);
  const [failed, setFailed] = useState<'pdf' | 'csv' | null>(null);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [bankHandoverOpen, setBankHandoverOpen] = useState(false);
  const { report, month } = props;
  const suffix = report.year + (month ? '-' + String(month).padStart(2, '0') : '');
  useEffect(() => () => active.current?.abort(), []);

  const download = async (format: 'pdf' | 'csv') => {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setBusy(format);
    setFailed(null);
    try {
      const blob = format === 'pdf'
        ? (await import('@/services/managementOverviewPdf')).createManagementOverviewPdf(props)
        : await downloadManagementInvoices(report.year, month, { signal: request.signal });
      if (request.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const revokeUrl = URL.revokeObjectURL.bind(URL);
      const link = document.createElement('a');
      link.href = url;
      link.download = format === 'pdf' ? `BWA-Beleguebersicht-${suffix}.pdf` : `Rechnungsbelege-${suffix}.csv`;
      try { link.click(); } finally { window.setTimeout(() => revokeUrl(url), 1000); }
    } catch {
      if (!request.signal.aborted) setFailed(format);
    } finally {
      active.current = null;
      if (!request.signal.aborted) setBusy(null);
    }
  };

  return <section aria-label="Downloads zur Auswertung" className="space-y-2 rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void download('pdf')}>
        <Download className="mr-2 h-4 w-4" aria-hidden="true" />{busy === 'pdf' ? 'PDF wird erstellt…' : 'Kleine BWA als PDF'}
      </Button>
      <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void download('csv')}>
        <Download className="mr-2 h-4 w-4" aria-hidden="true" />{busy === 'csv' ? 'CSV wird erstellt…' : 'Rechnungsbelege als CSV'}
      </Button>
    </div>
    <p className="text-xs text-muted-foreground">Für {props.periodLabel}. Die CSV enthält Ausgangsrechnungen, freigegebene Eingangsrechnungen und ihre gespeicherten Bauvorhaben.</p>
    {failed && <p role="alert" className="text-sm text-destructive">{failed === 'pdf' ? 'Die PDF konnte nicht erstellt werden.' : 'Die CSV konnte nicht geladen werden. Bei großen Jahreslisten bitte einen Monat wählen.'}</p>}
    <details className="space-y-2" onToggle={event => setHandoverOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer py-2 text-sm font-medium">Rechnungsübergabe an die Buchhaltung</summary>
      {handoverOpen && <AccountingHandoverPanel organizationId={report.organizationId} year={report.year} month={month} periodLabel={props.periodLabel} />}
    </details>
    {props.bank && <details className="space-y-2" onToggle={event => setBankHandoverOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer py-2 text-sm font-medium">Banknachweise an die Buchhaltung</summary>
      {bankHandoverOpen && <AccountingHandoverPanel kind="BANK" organizationId={report.organizationId} year={report.year} month={month} periodLabel={props.periodLabel} />}
    </details>}
  </section>;
}
