import { useEffect, useState } from 'react';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { formatReportMoney } from '@/domain/reportMoney';
import { getBankEntrySource, type BankEntrySource, type BankEntrySourceKey } from '@/services/api/bankStatementApi';

const bankDate = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' });
const importDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' });

export function ManagementBankSourceDialog({ organizationId, selection, onClose }: {
  organizationId: string; selection: BankEntrySourceKey; onClose: () => void;
}) {
  const [source, setSource] = useState<BankEntrySource | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setSource(null);
    setError(false);
    void getBankEntrySource(organizationId, selection, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setSource(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [organizationId, selection, revision]);

  const movement = source?.detail ?? source;
  return <DocumentDialog open onOpenChange={open => { if (!open) onClose(); }} title="Bankbuchung"
    description="Geprüfte Buchungsdaten aus dem gespeicherten Kontoauszug." cancelLabel="Zurück zum Zahlungsnachweis" width="max-w-xl" footer={null}>
    {error ? <div role="alert" className="space-y-3">
      <p>Die Bankbuchung konnte nicht aus dem gespeicherten Kontoauszug geladen werden.</p>
      <Button variant="outline" onClick={() => setRevision(value => value + 1)}>Erneut laden</Button>
    </div> : !source || !movement ? <p role="status">Bankbuchung wird geladen…</p> : <>
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <SourceField label="Bankreferenz" value={source.bookingId} />
        <SourceField label="Buchungsdatum" value={bankDate.format(new Date(source.bookingDate + 'T00:00:00Z'))} />
        <SourceField label={source.batch ? 'Gesamte Sammelbuchung' : 'Betrag laut Kontoauszug'} value={formatReportMoney(source.amount)} />
        {source.detail && <SourceField label={`Einzelumsatz ${source.detail.number}`} value={formatReportMoney(source.detail.amount)} />}
        <SourceField label={movement.amount.startsWith('-') ? 'Empfänger laut Bank' : 'Absender laut Bank'} value={movement.name || 'Nicht angegeben'} />
        <SourceField label="Verwendungszweck" value={movement.purpose || 'Nicht angegeben'} />
      </dl>
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-medium">Importnachweis</summary>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <SourceField label={source.sourceFormat === 'CSV' ? 'CSV-Datei' : 'CAMT-Datei'} value={source.fileName} />
          <SourceField label="Konto endet auf" value={source.accountSuffix} />
          <SourceField label="Importiert am" value={importDate.format(new Date(source.importedAt))} />
          <SourceField label="SHA-256 der Quelldatei" value={source.sourceSha256} />
        </dl>
      </details>
    </>}
  </DocumentDialog>;
}

function SourceField({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{value}</dd>
  </div>;
}
