import { useId, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatReportMoney as money } from '@/domain/reportMoney';
import type { ManagementBankEvidenceQuery, ManagementBankPaymentKind, ManagementBankPaymentSummary, ManagementBankPaymentTotals } from '@/services/api/managementReportApi';
import { ManagementBankEvidencePanel } from './ManagementBankEvidencePanel';

const columns = [
  { key: 'customerReceipts', label: 'Kundenzahlungen', color: 'hsl(var(--primary))' },
  { key: 'customerRefunds', label: 'Kundenrückzahlungen', color: '#64748b' },
  { key: 'supplierPayments', label: 'Lieferantenzahlungen', color: '#b45309' },
  { key: 'supplierDiscounts', label: 'Lieferantenskonto' },
] as const;
const chartColumns = columns.filter(column => 'color' in column);
const shortMonth = new Intl.DateTimeFormat('de-DE', { month: 'short', timeZone: 'UTC' });
const longMonth = new Intl.DateTimeFormat('de-DE', { month: 'long', timeZone: 'UTC' });
const monthLabel = (value: string, format = shortMonth) => format.format(new Date(value + '-01T00:00:00Z'));
const compact = new Intl.NumberFormat('de-DE', { notation: 'compact' });

export function ManagementBankPaymentsPanel({ organizationId, summary, year, month, cutoff, previousCutoff, onRefreshOverview }: {
  organizationId: string; summary: ManagementBankPaymentSummary; year: number; month?: number; cutoff: string; previousCutoff: string; onRefreshOverview: () => void;
}) {
  const headingId = useId();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [evidence, setEvidence] = useState<(Omit<ManagementBankEvidenceQuery, 'page'> & { expectedAmount: string }) | null>(null);
  const selected = month === undefined ? summary.yearTotals : summary.months[month - 1];
  const previous = month === undefined ? summary.previousYearTotals : summary.previousMonths[month - 1];
  const lastMonth = cutoff.slice(0, 7);
  const previousLastMonth = previousCutoff.slice(0, 7);
  const periodAvailable = month === undefined || summary.months[month - 1].month <= lastMonth;
  const previousAvailable = month === undefined || summary.previousMonths[month - 1].month <= previousLastMonth;
  const hasCashMovements = chartColumns.some(({ key }) => summary.yearTotals[key] !== '0.00');
  const chartData = summary.months.map(row => ({
    label: monthLabel(row.month), exact: row, ...Object.fromEntries(chartColumns.map(({ key }) => [key, row.month <= lastMonth ? Number(row[key]) : null])),
  }));
  const openEvidence = (button: HTMLButtonElement, kind: ManagementBankPaymentKind, expectedAmount: string, period: 'current' | 'previous', evidenceMonth?: number) => {
    trigger.current = button;
    setEvidence({ year, kind, expectedAmount, period, month: evidenceMonth });
  };
  const closeEvidence = () => { setEvidence(null); trigger.current?.focus(); };

  return <section aria-labelledby={headingId}>
    <Card>
      <CardHeader className="space-y-2">
        <CardTitle id={headingId} className="text-lg">Bestätigte Bankzahlungen</CardTitle>
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">Abgeglichene EUR-Zahlungen nach Bankdatum. Korrekturen fließen in den jeweiligen Bankmonat ein. Die Abdeckung hängt von den abgeglichenen Kontoauszügen ab.</p>
      </CardHeader>
      <CardContent className="min-w-0 space-y-5">
        {periodAvailable ? <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {columns.map(({ key, label }) => <div key={key} className="min-w-0 rounded-lg border p-3">
            <dt className="break-words text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-words text-xl font-semibold tabular-nums">{selected[key] === '0.00' ? money(selected[key])
              : <button type="button" aria-label={`Zahlungsnachweis: ${label}`} className="min-h-10 max-w-full text-left underline underline-offset-4"
                onClick={event => openEvidence(event.currentTarget, key, selected[key], 'current', month)}>{money(selected[key])}</button>}</dd>
            <dd className="mt-1 text-xs text-muted-foreground">{previousAvailable && previous[key] !== '0.00'
              ? <button type="button" aria-label={`Vorjahresnachweis: ${label}`} className="min-h-9 max-w-full break-words text-left underline underline-offset-4"
                onClick={event => openEvidence(event.currentTarget, key, previous[key], 'previous', month)}>Vorjahr {money(previous[key])}</button>
              : <>Vorjahr {previousAvailable ? money(previous[key]) : 'außerhalb des Vergleichszeitraums'}</>}</dd>
          </div>)}
        </dl> : <p className="text-sm text-muted-foreground">Der ausgewählte Monat liegt außerhalb des aktuellen Zahlungszeitraums.</p>}
        {evidence && <ManagementBankEvidencePanel key={`${evidence.year}:${evidence.period}:${evidence.month ?? 'year'}:${evidence.kind}`}
          target={evidence} organizationId={organizationId} expectedAmount={evidence.expectedAmount}
          label={columns.find(column => column.key === evidence.kind)!.label} onClose={closeEvidence} onRefreshOverview={onRefreshOverview} />}
        {hasCashMovements && <div className="space-y-2">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{chartColumns.map(column => <span className="flex items-center gap-1.5" key={column.key}><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: column.color }} />{column.label}</span>)}</div>
          <div className="h-52 min-w-0" role="img" aria-label={`Verlauf der Bankzahlungen ${year}. Die exakten Beträge stehen in der Monatstabelle.`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="label" interval="preserveStartEnd" axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                <YAxis width={54} axisLine={false} tickLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }} tickFormatter={value => `${compact.format(Number(value))} €`} />
                <Tooltip formatter={(_value, name, entry) => {
                  const column = chartColumns.find(item => item.key === name);
                  const row = entry.payload.exact as ManagementBankPaymentTotals;
                  return column ? [money(row[column.key]), column.label] : [];
                }} contentStyle={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'hsl(var(--foreground))' }} />
                {chartColumns.map(column => <Bar key={column.key} dataKey={column.key} fill={column.color} radius={[3, 3, 0, 0]} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>}
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-medium">Zahlungen je Monat anzeigen</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[530px] text-sm">
              <caption className="sr-only">Bestätigte Bankzahlungen und Skonto je Monat in Euro, {year}</caption>
              <thead><tr className="border-b"><th scope="col" className="py-2 text-left">Monat</th>
                {columns.map(({ key, label }) => <th scope="col" key={key} className="px-2 py-2 text-right">{label}</th>)}
              </tr></thead>
              <tbody>{summary.months.filter(row => row.month <= lastMonth).map(row => <tr key={row.month} className="border-b last:border-0">
                <th scope="row" className="py-2 text-left font-medium">{monthLabel(row.month, longMonth)}</th>
                {columns.map(({ key, label }) => <td key={key} className="px-2 py-2 text-right tabular-nums">{row[key] === '0.00' ? money(row[key])
                  : <button type="button" aria-label={`Zahlungsnachweis ${monthLabel(row.month, longMonth)}: ${label}`} className="min-h-9 underline underline-offset-4"
                    onClick={event => openEvidence(event.currentTarget, key, row[key], 'current', Number(row.month.slice(5, 7)))}>{money(row[key])}</button>}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  </section>;
}
