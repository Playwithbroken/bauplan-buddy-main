import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { managementDueBuckets, type ManagementDueBucket } from '@/domain/managementDue';
import { formatReportMoney } from '@/domain/reportMoney';
import type { ManagementDueRow } from '@/services/api/managementReportApi';

export function ManagementDuePanel({ rows, asOfDate, onEvidence }: {
  rows: ManagementDueRow[]; asOfDate: string;
  onEvidence: (kind: 'open' | 'supplier_open', bucket?: ManagementDueBucket) => void;
}) {
  const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(asOfDate + 'T00:00:00Z'));
  return <Card>
    <CardHeader className="space-y-2 p-4 sm:p-6">
      <CardTitle className="text-lg">Fälligkeiten · aktueller Stand</CardTitle>
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">Welche offenen Belege Aufmerksamkeit brauchen und wann sie fällig sind. Unabhängig vom gewählten Auswertungsjahr und Monat.</p>
    </CardHeader>
    <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
      <p className="text-xs text-muted-foreground sm:hidden">Betrag antippen, um die zugehörigen Belege zu öffnen.</p>
      <div className="overflow-x-auto rounded-lg border" role="region" aria-label="Fälligkeiten, bei Bedarf seitlich scrollen" tabIndex={0}>
        <table className="block w-full text-sm sm:table sm:min-w-[540px]">
          <caption className="sr-only">Offene Belege nach Fälligkeit am {date}. Kunden brutto, Lieferanten netto; keine Verrechnung.</caption>
          <thead className="sr-only sm:not-sr-only sm:table-header-group"><tr className="border-b bg-muted/20"><th className="p-3 text-left">Fälligkeit am {date}</th><th className="p-3 text-right">Kunden · brutto</th><th className="p-3 text-right">Lieferanten · netto</th></tr></thead>
          <tbody className="block sm:table-row-group">{rows.map((row, index) => {
            const label = managementDueBuckets[index].label;
            return <tr key={row.key} className={`grid grid-cols-2 gap-x-3 border-b p-3 last:border-0 sm:table-row sm:p-0 ${index === 4 ? 'border-t-2' : ''}`}>
              <th scope="row" className="col-span-2 mb-2 text-left font-medium sm:mb-0 sm:p-3">{label}</th>
              <td className="min-w-0 sm:p-3 sm:text-right"><span className="mb-1 block text-xs text-muted-foreground sm:hidden">Kunden · brutto</span><DueAmount label={`Kundenbelege: ${label}`} amount={row.receivablesGross} count={row.receivablesCount} onClick={() => onEvidence('open', row.key)} /></td>
              <td className="min-w-0 sm:p-3 sm:text-right"><span className="mb-1 block text-xs text-muted-foreground sm:hidden">Lieferanten · netto</span><DueAmount label={`Lieferantenbelege: ${label}`} amount={row.supplierNet} count={row.supplierCount} onClick={() => onEvidence('supplier_open', row.key)} /></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <p className="rounded-lg border bg-muted/20 p-3 text-xs leading-relaxed text-muted-foreground">Keine Liquiditätsprognose: Fälligkeitsdatum und Zahlungsstatus belegen keinen Geldfluss. Zentral erfasste Kunden-Teilzahlungen mindern den Restbetrag; Lieferanten-Teilzahlungen und Bankabgleich fehlen noch. Lieferantenbeträge sind netto, Kundenbeträge brutto – deshalb werden sie nicht gegeneinander verrechnet. Heute fällige Belege sind noch nicht überfällig.</p>
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => onEvidence('open')}>Alle offenen Kundenbelege</Button><Button variant="outline" onClick={() => onEvidence('supplier_open')}>Alle offenen Lieferantenbelege</Button></div>
    </CardContent>
  </Card>;
}
function DueAmount({ label, amount, count, onClick }: { label: string; amount: string; count: number; onClick: () => void }) {
  const content = <><span className="block break-all font-medium tabular-nums sm:whitespace-nowrap sm:break-normal">{formatReportMoney(amount)}</span><span className="block text-xs text-muted-foreground">{count} {count === 1 ? 'Beleg' : 'Belege'}</span></>;
  return count > 0 ? <button type="button" aria-label={label} onClick={onClick} className="min-h-11 max-w-full rounded px-1 text-left underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-right">{content}</button> : <span className="block px-1">{content}</span>;
}
