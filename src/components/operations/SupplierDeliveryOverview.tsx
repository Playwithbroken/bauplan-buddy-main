import { useId, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buildSupplierDeliveryRows, type SupplierDeliveryRow } from '@/domain/supplierDeliveryOverview';
import type { ProcurementOrderRecord } from '@/services/api/procurement.api';

const amount = (value: number | null) => value === null ? 'Nicht erfasst' : value.toLocaleString('de-DE', { maximumFractionDigits: 3 });
const statusLabels = { not_ordered: 'Noch nicht bestellt', open: 'Offen', partial: 'Teillieferung', complete: 'Vollständig angekommen', invalid: 'Mengen prüfen' };
const filterLabels = { all: 'Alle Positionen', open: 'Offene Lieferungen', overdue: 'Termin überschritten', complete: 'Vollständig angekommen' };
const quantities = (row: SupplierDeliveryRow) => [['Bestellt', row.ordered], ['Bestätigt', row.confirmed], ['Angekommen', row.received], ['Offen', row.open]] as const;
const quantityText = (value: number | null, unit: string) => `${amount(value)}${value !== null && unit ? ` ${unit}` : ''}`;

function DeliveryDate({ row }: { row: SupplierDeliveryRow }) {
  return <><p>{row.expectedDate ? <time dateTime={row.expectedDate}>{row.expectedDate.split('-').reverse().join('.')}</time> : 'Nicht angegeben'}</p><p className="text-xs text-muted-foreground">{row.dateSource === 'confirmed' ? 'Vom Lieferanten bestätigt' : row.dateSource === 'requested' ? 'Wunschtermin – nicht zugesagt' : 'Termin ungeklärt'}</p></>;
}

function DeliveryStatus({ row }: { row: SupplierDeliveryRow }) {
  return <div className="min-w-0 space-y-1"><Badge className="max-w-full whitespace-normal" variant="outline">{statusLabels[row.status]}</Badge>
    {row.overdue && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{row.dateSource === 'requested' ? 'Wunschtermin überschritten' : 'Bestätigter Termin überschritten'}</p>}
    {row.confirmationStatus === 'DEVIATION' && <p className="text-xs text-amber-700 dark:text-amber-300">AB mit Abweichungen</p>}
    {row.confirmationStatus === 'REJECTED' && <p className="text-xs text-destructive">Lieferant hat abgelehnt</p>}
  </div>;
}

export default function SupplierDeliveryOverview({ orders, today = new Date().toLocaleDateString('sv-SE') }: { orders: ProcurementOrderRecord[]; today?: string }) {
  const titleId = useId();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const rows = buildSupplierDeliveryRows(orders, today);
  const search = query.trim().toLocaleLowerCase('de-DE');
  const visible = rows.filter(row => `${row.orderNumber} ${row.supplierName} ${row.projectId ?? ''} ${row.projectLabel ?? ''} ${row.description}`.toLocaleLowerCase('de-DE').includes(search)
    && (filter === 'all' || filter === 'overdue' && row.overdue || filter === 'open' && ['open', 'partial'].includes(row.status) || filter === 'complete' && row.status === 'complete'));
  return <Card role="region" aria-labelledby={titleId} className="dialog-container min-w-0 [overflow-wrap:anywhere]"><CardHeader><CardTitle id={titleId} className="text-base">Lieferübersicht</CardTitle><p className="text-sm text-muted-foreground">Bestellt, vom Lieferanten bestätigt und tatsächlich angekommen bleiben getrennt. Restmengen beziehen sich auf die Bestellung.</p></CardHeader>
    <CardContent className="min-w-0 space-y-4">
      <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Offene Bestellpositionen</p><p className="text-2xl font-semibold">{rows.filter(row => ['open', 'partial'].includes(row.status)).length}</p></div>
        <div><p className="text-xs text-muted-foreground">Termin überschritten</p><p className="text-2xl font-semibold">{rows.filter(row => row.overdue).length}</p></div>
        <div><p className="text-xs text-muted-foreground">Vollständig angekommen</p><p className="text-2xl font-semibold">{rows.filter(row => row.status === 'complete').length}</p></div></div>
      <div role="group" aria-label="Lieferübersicht filtern" className="flex min-w-0 flex-wrap items-end gap-3">
        <label className="grid min-w-0 flex-1 basis-64 gap-1 text-sm font-medium">Suchen<Input aria-label="Lieferübersicht durchsuchen" placeholder="Bestellung, Lieferant, Projekt oder Artikel suchen" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className="grid min-w-0 max-w-full gap-1 text-sm font-medium">Lieferstatus<select aria-label="Lieferstatus filtern" className="min-h-11 min-w-0 max-w-full rounded-md border bg-background px-3 py-2 text-sm" value={filter} onChange={event => setFilter(event.target.value)}>{Object.entries(filterLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {(query || filter !== 'all') && <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => { setQuery(''); setFilter('all'); }}>Filter zurücksetzen</Button>}
      </div>
      <p role="status" className="text-sm text-muted-foreground">{visible.length} von {rows.length} Positionen{filter !== 'all' ? ` · ${filterLabels[filter as keyof typeof filterLabels]}` : ''}</p>
      {visible.length ? <>
        <ul aria-label="Lieferpositionen" className="min-w-0 space-y-3 dialog-lg:hidden">{visible.map(row => <li key={row.id}><article aria-label={`Lieferposition ${row.orderNumber} · ${row.description}`} className="min-w-0 space-y-4 rounded-lg border p-4 text-sm">
          <div className="space-y-1"><h4 className="whitespace-pre-wrap text-base font-semibold leading-6">{row.description}</h4><p className="text-muted-foreground">{row.orderNumber} · {row.supplierName}</p><p className="text-xs text-muted-foreground">{row.projectLabel ? `Projekt ${row.projectLabel}` : 'Unternehmen'}</p></div>
          <DeliveryStatus row={row} />
          <dl role="group" aria-label="Liefermengen" className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-3 rounded-md bg-muted/30 p-3">{quantities(row).map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className={label === 'Offen' ? 'font-semibold tabular-nums' : 'tabular-nums'}>{quantityText(value, row.unit)}</dd></div>)}</dl>
          {row.quantityDeviation && <p className="text-xs text-amber-700 dark:text-amber-300">Menge abweichend</p>}
          <div className="space-y-1 border-t pt-3"><p className="font-medium">Liefertermin</p><DeliveryDate row={row} /></div>
        </article></li>)}</ul>
        <div role="region" aria-label="Lieferpositionen als Tabelle" tabIndex={0} className="hidden min-w-0 max-w-full overflow-x-auto rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dialog-lg:block"><table className="w-full min-w-[56rem] text-left text-sm"><caption className="sr-only">Bestellpositionen mit bestätigten Terminen, Wareneingang und Restmengen</caption>
          <thead><tr className="border-b">{['Bestellung / Position', 'Bestellt', 'Bestätigt', 'Angekommen', 'Offen', 'Termin', 'Status'].map(label => <th key={label} scope="col" className="whitespace-nowrap p-2">{label}</th>)}</tr></thead>
          <tbody>{visible.map(row => <tr key={row.id} className="border-b align-top"><td className="min-w-48 max-w-sm p-2"><p className="whitespace-pre-wrap font-medium">{row.description}</p><p className="text-xs text-muted-foreground">{row.orderNumber} · {row.supplierName}</p><p className="text-xs text-muted-foreground">{row.projectLabel ? `Projekt ${row.projectLabel}` : 'Unternehmen'}</p></td>
            {quantities(row).map(([label, value]) => <td key={label} className={`whitespace-nowrap p-2 tabular-nums${label === 'Offen' ? ' font-medium' : ''}`}>{quantityText(value, row.unit)}{label === 'Bestätigt' && row.quantityDeviation && <p className="whitespace-normal text-xs text-amber-700 dark:text-amber-300">Menge abweichend</p>}</td>)}
            <td className="min-w-40 p-2"><DeliveryDate row={row} /></td><td className="p-2"><DeliveryStatus row={row} /></td>
          </tr>)}</tbody>
        </table></div>
      </> : <p className="text-sm text-muted-foreground">{rows.length ? 'Keine passenden Bestellpositionen.' : 'Noch keine Bestellpositionen vorhanden.'}</p>}
      <p className="text-xs text-muted-foreground">Eine AB ist kein Liefernachweis. Angekommene Mengen werden erst nach bestätigtem Warenempfang erhöht. Bei manuell erfassten ABs ohne Positionsdaten bleibt die bestätigte Menge offen.</p>
    </CardContent></Card>;
}
