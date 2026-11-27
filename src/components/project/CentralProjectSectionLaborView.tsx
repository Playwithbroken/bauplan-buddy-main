import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { formatReportMoney } from '@/domain/reportMoney';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import { getProjectSectionLabor, type SectionLaborReport, type SectionLaborRow } from '@/services/api/projectSectionLabor.api';
import { getPurchaseSections, type PurchaseSectionReport } from '@/services/api/projectPurchaseSections.api';

type Props = { projectId: string; organizationId: string };
const dateFormat = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', dateStyle: 'medium' });

export default function CentralProjectSectionLaborView(props: Props) {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <p role="status">Firmenkonto wird geladen …</p>;
  if (!isAuthenticated || !user?.id || user.organizationId !== props.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER'].includes(user.role)) {
    return <p role="alert">Für diese Auswertung ist ein aktives Führungskonto dieser Firma erforderlich.</p>;
  }
  return <SectionLaborContent key={`${props.organizationId}/${user.id}/${user.role}/${props.projectId}`} {...props} viewerId={user.id} />;
}

function SectionLaborContent({ projectId, organizationId, viewerId }: Props & { viewerId: string }) {
  const [report, setReport] = useState<SectionLaborReport | 'error' | null>(null);
  const [purchases, setPurchases] = useState<PurchaseSectionReport | 'error' | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    void getProjectSectionLabor(projectId, organizationId, viewerId, { signal: request.signal }).then(
      data => { if (!request.signal.aborted) setReport(data); },
      () => { if (!request.signal.aborted) setReport('error'); },
    );
    void getPurchaseSections(projectId, organizationId, viewerId, { signal: request.signal }).then(
      data => { if (!request.signal.aborted) setPurchases(data); },
      () => { if (!request.signal.aborted) setPurchases('error'); },
    );
    return () => request.abort();
  }, [projectId, organizationId, viewerId, revision]);

  const purchaseBySection = new Map(purchases && purchases !== 'error' ? purchases.sections.map(section => [section.id, section.net]) : []);
  const currentPurchases = report && report !== 'error' && purchases && purchases !== 'error'
    && purchases.asOfDate === report.asOfDate && purchaseBySection.size === report.rows.length - 1
    && report.rows.every(row => !row.section || purchaseBySection.has(row.section.id)) ? purchases : null;
  const unassignedPurchase = currentPurchases?.unassignedNet;
  const rows = report && report !== 'error'
    ? report.rows.filter(row => row.section || row.taskCount || row.approvedMinutes || row.pendingMinutes || row.manualCosts?.count
      || (unassignedPurchase && unassignedPurchase !== '0.00')) : [];
  return <section className="dialog-container min-w-0 space-y-4" aria-label="Stunden und Kosten je Bauabschnitt">
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h3 className="text-lg font-semibold">Stunden und Kosten je Bauabschnitt</h3>
        <p className="mt-1 text-sm text-muted-foreground">Planstunden folgen der aktuellen Aufgabenplanung. Erfasste Stunden behalten den Bauabschnitt der Buchung.</p>
      </div>
      <Button type="button" variant="outline" size="sm" disabled={report === null || purchases === null} onClick={() => {
        setReport(null);
        setPurchases(null);
        setRevision(value => value + 1);
      }}>
        <RefreshCw className="mr-2 size-4" aria-hidden="true" />Aktualisieren
      </Button>
    </header>
    {report === null && <p role="status" className="text-sm">Auswertung wird geladen …</p>}
    {report === 'error' && <p role="alert" className="text-sm">Die Bauabschnitte konnten nicht geladen werden. Bitte aktualisieren.</p>}
    {report && report !== 'error' && <>
      <p className="text-sm text-muted-foreground">Stand {dateFormat.format(new Date(report.asOfDate + 'T00:00:00Z'))}. Einkaufsbeträge werden im Reiter „Einkauf“ zugeordnet.</p>
      {!currentPurchases && <p role="status" className="text-sm text-muted-foreground">{purchases === null ? 'Einkaufskosten werden geladen …'
        : 'Einkaufskosten je Bauabschnitt sind derzeit nicht verfügbar. Bitte aktualisieren.'}</p>}
      {currentPurchases?.foreignCurrency && <p className="text-sm text-muted-foreground">Fremdwährungsbeträge stehen separat im Reiter „Einkauf“.</p>}
      {report.rows[0]?.manualCosts === undefined && <p role="status" className="text-sm text-muted-foreground">Manuelle Abschnittskosten sind mit diesem Serverstand noch nicht verfügbar.</p>}
      {rows.length ? <div className="grid gap-3 dialog-md:grid-cols-2">
        {rows.map(row => <SectionCard key={row.section ? `section/${row.section.id}` : 'unassigned'} row={row}
          purchaseNet={currentPurchases ? row.section ? purchaseBySection.get(row.section.id) : unassignedPurchase : undefined} />)}
      </div> : <p className="rounded-lg border p-4 text-sm text-muted-foreground">Noch keine Bauabschnitte, Planaufgaben, Arbeitszeiten oder manuellen Kosten vorhanden.</p>}
    </>}
  </section>;
}

function SectionCard({ row, purchaseNet }: { row: SectionLaborRow; purchaseNet?: string }) {
  const delta = row.deltaMinutes;
  const values = [
    { label: 'Planstunden', value: formatPlanMinutes(row.budgetMinutes) },
    { label: 'Freigegebene Ist-Stunden', value: formatPlanMinutes(row.approvedMinutes) },
    { label: 'Ist minus Plan', value: delta === null ? '—' : `${delta < 0 ? '−' : delta > 0 ? '+' : ''}${formatPlanMinutes(Math.abs(delta))}`, overPlan: delta !== null && delta > 0 },
    { label: 'Stunden in Prüfung', value: formatPlanMinutes(row.pendingMinutes) },
    { label: 'Freigegebene Arbeitskosten', value: formatReportMoney(row.approvedLaborNet) },
  ];
  if (row.manualCosts) values.push({ label: 'Manuelle Kosten netto', value: formatReportMoney(row.manualCosts.net) });
  if (purchaseNet !== undefined) values.push({ label: 'Einkaufskosten netto', value: formatReportMoney(purchaseNet) });
  return <article className="min-w-0 rounded-lg border p-3 dialog-sm:p-4">
    <h4 className="break-words font-semibold">{row.section?.name ?? 'Ohne Bauabschnitt'}</h4>
    <dl className="mt-2 divide-y text-sm">
      {values.map(({ label, value, overPlan }) => <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className={`whitespace-nowrap font-medium tabular-nums ${overPlan ? 'text-amber-800 dark:text-amber-300' : ''}`}>{value}</dd>
      </div>)}
    </dl>
    {row.missingTasks > 0 && <p className="mt-2 text-sm text-muted-foreground">
      {row.missingTasks} von {row.taskCount} Aufgaben ohne Planstunden. Erfasste Teilplanung {formatPlanMinutes(row.knownMinutes)}.
    </p>}
    {row.legacyEntries > 0 && <p className="mt-2 text-sm text-muted-foreground">
      Ältere Buchungen ohne gespeicherten Bauabschnitt: {row.legacyEntries}.
    </p>}
  </article>;
}
