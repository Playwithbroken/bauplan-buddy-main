import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import type { ProjectCostBasis } from '../../../backend/common/src/projectCostPlan';
import { Button } from '@/components/ui/button';
import { formatReportCents, formatReportMoney } from '@/domain/reportMoney';
import { getProjectFinancialOverview, type ProjectFinancialOverview } from '@/services/api/managementReportApi';
import { getProjectCostReport, type ProjectCostReport } from '@/services/api/projectCosts.api';
import { getProjectLaborReport, type ProjectLaborReport } from '@/services/api/projectLabor.api';
import { getCostAdjustments, type AdjustmentReport } from '@/services/api/projectCostAdjustments.api';
import { getProjectHours, type ProjectHoursReport } from '@/services/api/projectHours.api';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import CentralProjectCostPlan from './CentralProjectCostPlan';
import { directCostCents, projectCostBasis } from '@/domain/projectCostBasis';

type Props = { projectId: string; organizationId: string };
type Figures = {
  financial: ProjectFinancialOverview | null; purchase: ProjectCostReport | null; labor: ProjectLaborReport | null;
  adjustments: AdjustmentReport | null; hours: ProjectHoursReport | null;
};
const available = <T,>(result: PromiseSettledResult<T>) => result.status === 'fulfilled' ? result.value : null;
const unavailable = 'Nicht verfügbar';
const cents = (money: string) => BigInt(money.replace('.', ''));
const amount = (money: string | null) => money === null ? unavailable : formatReportMoney(money);
const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', dateStyle: 'medium' });
const displayDay = (value: string) => day.format(new Date(value + 'T00:00:00Z'));
const hoursText = (minutes: number | null | undefined) => minutes === undefined ? unavailable : formatPlanMinutes(minutes);

export default function CentralProjectSollIstView(props: Props) {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <p role="status">Firmenkonto wird geladen …</p>;
  if (!isAuthenticated || !user?.id || user.organizationId !== props.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER'].includes(user.role)) {
    return <p role="alert">Für den Projektvergleich ist ein aktives Führungskonto dieser Firma erforderlich.</p>;
  }
  return <DialogAccountProvider organizationId={props.organizationId} userId={user.id}>
    <SollIstContent key={`${props.organizationId}/${user.id}/${user.role}/${props.projectId}`} {...props} viewerId={user.id} />
  </DialogAccountProvider>;
}

function SollIstContent({ projectId, organizationId, viewerId }: Props & { viewerId: string }) {
  const [figures, setFigures] = useState<Figures | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    const options = { signal: request.signal };
    setFigures(null);
    void Promise.allSettled([
      getProjectFinancialOverview(projectId, organizationId, options),
      getProjectCostReport(projectId, organizationId, options),
      getProjectLaborReport(projectId, organizationId, options),
      getCostAdjustments(projectId, organizationId, options),
      getProjectHours(projectId, organizationId, viewerId, 'PROJECT', options),
    ] as const).then(([financial, purchase, labor, adjustments, hours]) => {
      if (!request.signal.aborted) setFigures({ financial: available(financial), purchase: available(purchase), labor: available(labor),
        adjustments: available(adjustments), hours: available(hours) });
    });
    return () => request.abort();
  }, [projectId, organizationId, viewerId, revision]);

  const basis = figures ? projectCostBasis(figures) : null;
  return <section aria-label="Soll-Ist-Vergleich des Bauvorhabens" className="dialog-container min-w-0 space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="text-lg font-semibold">Soll und Ist im Bauvorhaben</h3>
        <p className="text-sm text-muted-foreground">Gesamtes Bauvorhaben. Beträge in Euro netto, Stunden aus der aktuellen Aufgabenplanung.</p>
      </div>
      <Button type="button" variant="outline" size="sm" disabled={!figures} onClick={() => setRevision(value => value + 1)}>
        <RefreshCw className="mr-2 size-4" aria-hidden="true" />Aktualisieren
      </Button>
    </header>
    <CentralProjectCostPlan projectId={projectId} organizationId={organizationId} basis={basis} refreshToken={revision} />
    {figures ? <Overview figures={figures} costBasis={basis} /> : <p role="status" className="text-sm">Plan- und Istwerte werden geladen …</p>}
  </section>;
}

function Overview({ figures: { financial, purchase, labor, adjustments, hours }, costBasis }: { figures: Figures; costBasis: ProjectCostBasis | null }) {
  const euroPurchase = purchase?.totals.find(total => total.currency === 'EUR');
  const purchaseNet = purchase ? euroPurchase?.approvedNet ?? '0.00' : null;
  const laborNet = labor?.approvedLaborCost ?? null;
  const manualNet = adjustments?.netAmount ?? null;
  const direct = costBasis ? formatReportCents(directCostCents(costBasis)) : unavailable;
  const remaining = financial?.orders.net != null
    ? formatReportCents(cents(financial.orders.net) - cents(financial.billedNet)) : unavailable;
  const delta = hours?.comparison.deltaMinutes;
  const consumed = hours?.comparison.consumedBasisPoints;
  const comparablePurchase = euroPurchase && purchase?.entries.some(row => row.currency === 'EUR' && row.status !== 'PENDING_REVIEW' && row.orderBasisNet !== null);
  const foreign = Boolean(financial?.foreignInvoiceCount || financial?.orders.foreignCount || purchase?.totals.some(row => row.currency !== 'EUR'));
  const knownDates = [...new Set([financial, purchase, labor, adjustments, hours].flatMap(source => source ? [source.asOfDate] : []))].sort();
  if (!knownDates.length) return <p role="alert" className="text-sm">Der Vergleich ist momentan nicht verfügbar. Bitte erneut laden.</p>;
  const partial = !(financial && purchase && labor && adjustments && hours);
  return <>
    {partial && <p role="status" className="rounded-md border bg-muted/30 p-3 text-sm">Einzelne Quellen sind momentan nicht verfügbar. Die übrigen Werte stehen zur Prüfung bereit.</p>}
    {knownDates.length > 1 && <p role="status" className="rounded-md border bg-muted/30 p-3 text-sm">Die Quellen haben unterschiedliche Stichtage. Laden Sie den Vergleich erneut.</p>}
    {foreign && <p role="status" className="rounded-md border bg-muted/30 p-3 text-sm">Das Bauvorhaben enthält Fremdwährungsbelege. Der Betragsvergleich umfasst die Euro-Belege.</p>}
    <div className="grid gap-3 dialog-md:grid-cols-2">
      <section className="min-w-0 rounded-lg border p-4" aria-label="Auftrag und Rechnungen">
        <h4 className="text-base font-semibold leading-6">Auftrag und Rechnungen</h4>
        <dl className="mt-2 divide-y text-sm">
          <Row label="Bestätigter Auftragswert netto" value={financial ? financial.orders.net === null ? 'Kein bestätigter EUR-Auftragswert' : formatReportMoney(financial.orders.net) : unavailable} />
          <Row label="Fakturiert netto" value={amount(financial?.billedNet ?? null)} />
          <Row label="Auftragswert minus fakturiert" value={remaining} emphasized />
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">Rechnungswert einschließlich gebuchter Stornos und Verrechnungen. Der Unterschied zum Auftrag zeigt den Abrechnungsstand.</p>
      </section>
      <section className="min-w-0 rounded-lg border p-4" aria-label="Aufgabenbudget und Arbeitszeit">
        <h4 className="text-base font-semibold leading-6">Aufgabenbudget und Arbeitszeit</h4>
        <dl className="mt-2 divide-y text-sm">
          <Row label="Geplante Stunden" value={hoursText(hours?.plan.budgetMinutes)} />
          <Row label="Freigegebene Ist-Stunden" value={hoursText(hours?.actual.approved.minutes)} />
          <Row label="Ist minus Plan" value={delta == null ? unavailable : `${delta < 0 ? '−' : delta > 0 ? '+' : ''}${formatPlanMinutes(Math.abs(delta))}`} emphasized />
          <Row label="Offene Stunden in Prüfung" value={hoursText(hours?.actual.pending.minutes)} />
        </dl>
        {consumed != null && <div className="mt-2 space-y-1">
          <p className="text-xs text-muted-foreground">Freigegebene Ist-Zeit entspricht {new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(consumed / 100)} % des Stundenbudgets.</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div className={`h-full rounded-full ${consumed > 10000 ? 'bg-amber-600' : 'bg-primary'}`} style={{ width: `${Math.min(100, consumed / 100)}%` }} />
          </div>
        </div>}
        {hours?.plan.budgetMinutes === null && <p className="mt-2 text-xs text-muted-foreground">{hours.plan.taskCount
          ? `${hours.plan.missingTasks} von ${hours.plan.taskCount} Aufgaben ohne Planstunden. Erfasste Teilplanung ${formatPlanMinutes(hours.plan.knownMinutes)}.`
          : 'Für dieses Bauvorhaben sind noch keine aktiven Aufgaben geplant.'}</p>}
      </section>
      <section className="min-w-0 rounded-lg border p-4" aria-label="Erfasste direkte Istkosten">
        <h4 className="text-base font-semibold leading-6">Erfasste direkte Istkosten</h4>
        <dl className="mt-2 divide-y text-sm">
          <Row label="Freigegebene Einkaufsbelege" value={amount(purchaseNet)} />
          <Row label="Freigegebene interne Arbeitskosten" value={amount(laborNet)} />
          <Row label="Manuelle Beträge" value={amount(manualNet)} />
          <Row label="Summe erfasster Istkosten" value={direct} emphasized />
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">Die Summe umfasst diese drei Kostenquellen.</p>
      </section>
      <section className="min-w-0 rounded-lg border p-4" aria-label="Einkauf und offene Bestellungen">
        <h4 className="text-base font-semibold leading-6">Einkauf und offene Bestellungen</h4>
        <dl className="mt-2 divide-y text-sm">
          <Row label="Bestellt, noch nicht geliefert" value={amount(purchase ? euroPurchase?.openCommitmentNet ?? '0.00' : null)} />
          <Row label="Geliefert, noch ohne freigegebene Rechnung" value={amount(purchase ? euroPurchase?.receivedUninvoicedNet ?? '0.00' : null)} />
          {comparablePurchase && <>
            <Row label="Bestellwert der abgerechneten Mengen" value={amount(euroPurchase.orderBasisNet)} />
            <Row label="Rechnungswert dieser Positionen" value={formatReportCents(cents(euroPurchase.orderBasisNet) + cents(euroPurchase.priceVarianceNet))} />
            <Row label="Rechnungs- minus Bestellwert" value={amount(euroPurchase.priceVarianceNet)} emphasized />
          </>}
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">Die offenen Bestellwerte basieren auf den Bestellpreisen. Freigegebene Rechnungsbeträge stehen bei den Istkosten.</p>
      </section>
    </div>
    {knownDates.length === 1 && <p className="text-xs text-muted-foreground">Stichtag {displayDay(knownDates[0])}. Einzelbelege stehen in den jeweiligen Reitern.</p>}
  </>;
}

function Row({ label, value, emphasized = false }: { label: string; value: string; emphasized?: boolean }) {
  return <div className={`flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 ${emphasized ? 'font-semibold' : ''}`}>
    <dt className="min-w-0">{label}</dt><dd className="max-w-full break-words text-right tabular-nums">{value}</dd>
  </div>;
}
