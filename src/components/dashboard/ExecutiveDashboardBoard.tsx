import { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildExecutiveMonthlyRows,
  summarizeExecutiveYear,
} from "@/domain/executiveDashboard";
import type { LocalWorkspace } from "@/domain/workspace";
import { buildSupplierInvoiceMatch } from "@/domain/operations";
import { formatEuroAmount as money } from "@/domain/lineItems";

export default function ExecutiveDashboardBoard({ store }: { store: LocalWorkspace }) {
  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    [
      ...store.projects.map((item) => item.date),
      ...store.invoices.map((item) => item.date),
      ...store.purchaseOrders.map((item) => item.orderDate),
      ...store.supplierInvoices.map((item) => item.invoiceDate),
    ].forEach((value) => {
      const year = Number(value?.slice(0, 4));
      if (Number.isInteger(year)) years.add(year);
    });
    return [...years].sort((left, right) => right - left);
  }, [store.invoices, store.projects, store.purchaseOrders, store.supplierInvoices]);
  const [year, setYear] = useState(availableYears[0]);
  const rows = useMemo(() => buildExecutiveMonthlyRows(store, year), [store, year]);
  const summary = useMemo(() => summarizeExecutiveYear(rows), [rows]);
  const maximum = Math.max(
    1,
    ...rows.flatMap((row) => [row.orderIntake, row.billed, row.paid, row.purchases, row.supplierInvoices, row.supplierPayments, row.actualCosts]),
  );
  const blockedSupplierInvoices = store.supplierInvoices.filter((invoice) =>
    buildSupplierInvoiceMatch(
      invoice,
      store.purchaseOrders.find((order) => order.id === invoice.purchaseOrderId),
      store.supplierInvoices,
    ).status === "blocked",
  ).length;

  return (
    <section className="min-w-0 space-y-4 border-t pt-5 [overflow-wrap:anywhere]" aria-labelledby="executive-dashboard-title">
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-80"><div className="flex items-center gap-2"><BarChart3 className="h-5 w-5 shrink-0 text-muted-foreground" /><h2 id="executive-dashboard-title" className="min-w-0 text-xl font-semibold">Geschäftsführung: Zahlen und Fakten</h2></div><p className="mt-1 text-sm text-muted-foreground">Auftragseingang, Ausgangs- und Eingangsrechnungen, Zahlungen, Bestellungen und Ist-Kosten bleiben getrennt nachvollziehbar.</p></div>
        <label className="shrink-0 space-y-1 text-sm font-medium">Geschäftsjahr<select className="flex h-10 rounded-md border bg-background px-3" value={year} onChange={(event) => setYear(Number(event.target.value))}>{availableYears.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      </div>
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3 [&_p]:break-words [&_p]:tabular-nums">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Auftragseingang</p><p className="mt-1 text-2xl font-semibold">{money(summary.orderIntake)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Fakturiert netto</p><p className="mt-1 text-2xl font-semibold">{money(summary.billed)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Zahlungseingang</p><p className="mt-1 text-2xl font-semibold">{money(summary.paid)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Bestellvolumen</p><p className="mt-1 text-2xl font-semibold">{money(summary.purchases)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Eingangsrechnungen</p><p className="mt-1 text-2xl font-semibold">{money(summary.supplierInvoices)}</p><p className="text-xs text-muted-foreground">{blockedSupplierInvoices} Zahlungssperre(n)</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Auszahlungen</p><p className="mt-1 text-2xl font-semibold">{money(summary.supplierPayments)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Erfasste Ist-Kosten</p><p className="mt-1 text-2xl font-semibold">{money(summary.actualCosts)}</p></CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle className="text-base">Monatsentwicklung</CardTitle></CardHeader><CardContent><div className="overflow-x-auto"><div className="min-w-[920px] space-y-2">{rows.map((row) => <div key={row.month} className="grid grid-cols-[70px_minmax(0,1fr)_110px] items-center gap-3 text-xs"><span className="font-medium">{row.month.slice(5)}/{row.month.slice(2, 4)}</span><div className="grid h-8 grid-cols-7 items-end gap-1 rounded bg-muted/50 px-1" title={`Auftrag ${money(row.orderIntake)}, fakturiert ${money(row.billed)}, bezahlt ${money(row.paid)}, bestellt ${money(row.purchases)}, Eingangsrechnungen ${money(row.supplierInvoices)}, Auszahlungen ${money(row.supplierPayments)}, Ist-Kosten ${money(row.actualCosts)}`}><span className="bg-teal-600" style={{ height: `${Math.max(row.orderIntake ? 8 : 0, row.orderIntake / maximum * 100)}%` }} /><span className="bg-sky-600" style={{ height: `${Math.max(row.billed ? 8 : 0, row.billed / maximum * 100)}%` }} /><span className="bg-emerald-600" style={{ height: `${Math.max(row.paid ? 8 : 0, row.paid / maximum * 100)}%` }} /><span className="bg-violet-600" style={{ height: `${Math.max(row.purchases ? 8 : 0, row.purchases / maximum * 100)}%` }} /><span className="bg-amber-600" style={{ height: `${Math.max(row.supplierInvoices ? 8 : 0, row.supplierInvoices / maximum * 100)}%` }} /><span className="bg-orange-600" style={{ height: `${Math.max(row.supplierPayments ? 8 : 0, row.supplierPayments / maximum * 100)}%` }} /><span className="bg-rose-600" style={{ height: `${Math.max(row.actualCosts ? 8 : 0, row.actualCosts / maximum * 100)}%` }} /></div><span className="text-right text-muted-foreground">{money(row.billed)}</span></div>)}</div></div><div className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="text-teal-700">■ Auftragseingang</span><span className="text-sky-700">■ Fakturiert</span><span className="text-emerald-700">■ Zahlungseingang</span><span className="text-violet-700">■ Bestellt</span><span className="text-amber-700">■ Eingangsrechnung</span><span className="text-orange-700">■ Auszahlung</span><span className="text-rose-700">■ Ist-Kosten</span></div></CardContent></Card>
    </section>
  );
}
