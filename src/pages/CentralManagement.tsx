import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { LayoutWithSidebar } from '@/components/LayoutWithSidebar';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getManagementReport, type ManagementReport, type ManagementTotals } from '@/services/api/managementReportApi';
import { formatReportMoney as money } from '@/domain/reportMoney';
import { ManagementEvidencePanel } from '@/components/dashboard/ManagementEvidencePanel';
import type { ManagementEvidenceKind } from '@/services/api/managementReportApi';
import { ManagementDuePanel } from '@/components/dashboard/ManagementDuePanel';
import { ManagementBankPaymentsPanel } from '@/components/dashboard/ManagementBankPaymentsPanel';
import { ManagementDownloads } from '@/components/dashboard/ManagementDownloads';
import type { ManagementDueBucket } from '@/domain/managementDue';
import PersonalAgenda from '@/components/dashboard/PersonalAgenda';
import { PersonalDashboardPanel } from '@/components/dashboard/PersonalDashboardPanel';
import { DraftRecoveryBanner } from '@/components/DraftRecoveryBanner';
import { CompanyWorkAndCapacityPanel } from '@/components/dashboard/CompanyWorkAndCapacityPanel';

const monthNames = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const date = (value: string) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
const percentage = (value: string, previous: string) => Number(previous) > 0 ? `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1, signDisplay: 'always' }).format((Number(value) - Number(previous)) / Number(previous) * 100)} %` : null;

export type FinanceVisibilityScope = 'all_managers' | 'admin_only' | 'allowlist';
interface FinanceAccessPolicy {
  scope: FinanceVisibilityScope;
  allowedEmailsOrIds: string[];
  maskNumbersByDefault: boolean;
}

const policyStorageKey = (organizationId: string) => `bauplan_finance_access_policy_${organizationId}`;

function readFinanceAccessPolicy(organizationId: string): FinanceAccessPolicy {
  try {
    const raw = localStorage.getItem(policyStorageKey(organizationId));
    if (!raw) {
      return { scope: 'all_managers', allowedEmailsOrIds: ['admin@bauplan.local'], maskNumbersByDefault: false };
    }
    const parsed = JSON.parse(raw) as Partial<FinanceAccessPolicy>;
    const scope: FinanceVisibilityScope =
      parsed.scope === 'admin_only' || parsed.scope === 'allowlist' || parsed.scope === 'all_managers'
        ? parsed.scope
        : 'all_managers';
    const allowedEmailsOrIds = Array.isArray(parsed.allowedEmailsOrIds)
      ? parsed.allowedEmailsOrIds.map(v => String(v).trim().toLowerCase()).filter(Boolean)
      : ['admin@bauplan.local'];
    return {
      scope,
      allowedEmailsOrIds,
      maskNumbersByDefault: Boolean(parsed.maskNumbersByDefault),
    };
  } catch {
    return { scope: 'all_managers', allowedEmailsOrIds: ['admin@bauplan.local'], maskNumbersByDefault: false };
  }
}

function isUserAllowedToViewFinancials(
  user: { id?: string; email?: string; role?: string } | null | undefined,
  policy: FinanceAccessPolicy,
): boolean {
  if (!user || !user.role || !['ADMIN', 'MANAGER'].includes(user.role)) return false;
  if (user.role === 'ADMIN') return true;
  if (policy.scope === 'admin_only') return false;
  if (policy.scope === 'allowlist') {
    const email = (user.email || '').trim().toLowerCase();
    const id = (user.id || '').trim().toLowerCase();
    return policy.allowedEmailsOrIds.some(entry => entry === email || entry === id);
  }
  return true;
}

export default function CentralManagement() {
  const { user } = useAuth();
  return <LayoutWithSidebar breadcrumbItems={[{ label: 'Geschäftsführung' }]}>
    {user?.organizationId && ['ADMIN', 'MANAGER'].includes(user.role)
      ? <ManagementWorkspace key={`${user.organizationId}:${user.id}:${user.role}`} organizationId={user.organizationId} userId={user.id} userEmail={user.email} userRole={user.role} />
      : <main className="mx-auto max-w-5xl space-y-6 px-4 py-8"><h1 className="text-2xl font-semibold">Ihr Arbeitsbereich</h1><DraftRecoveryBanner /><PersonalDashboardPanel /><PersonalAgenda /><p className="text-sm leading-relaxed text-muted-foreground">Finanzanalysen sind der Geschäftsführung und Verwaltung vorbehalten. Ihre freigegebenen Arbeitsbereiche bleiben verfügbar.</p><div className="flex flex-wrap gap-3"><Button asChild variant="outline"><Link to="/projects">Projekte öffnen</Link></Button><Button asChild><Link to="/invoices">Arbeitszettel öffnen</Link></Button></div></main>}
  </LayoutWithSidebar>;
}

function ManagementWorkspace({
  organizationId,
  userId,
  userEmail,
  userRole,
}: {
  organizationId: string;
  userId?: string;
  userEmail?: string;
  userRole?: string;
}) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  const [year, setYear] = useState(currentYear);
  const [period, setPeriod] = useState('year');
  const [revision, setRevision] = useState(0);
  const [policy, setPolicy] = useState<FinanceAccessPolicy>(() => readFinanceAccessPolicy(organizationId));
  const [numbersHidden, setNumbersHidden] = useState<boolean>(() => readFinanceAccessPolicy(organizationId).maskNumbersByDefault);
  const [allowlistInput, setAllowlistInput] = useState<string>(() => readFinanceAccessPolicy(organizationId).allowedEmailsOrIds.join(', '));

  const canViewFinancials = useMemo(
    () => isUserAllowedToViewFinancials({ id: userId, email: userEmail, role: userRole }, policy),
    [policy, userEmail, userId, userRole],
  );

  const updatePolicy = (patch: Partial<FinanceAccessPolicy>) => {
    setPolicy(prev => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(policyStorageKey(organizationId), JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  const [evidenceKind, setEvidenceKind] = useState<ManagementEvidenceKind | null>(null);
  const [evidenceBucket, setEvidenceBucket] = useState<ManagementDueBucket | undefined>();
  const evidenceRegion = useRef<HTMLDivElement>(null);
  const openEvidence = (kind: ManagementEvidenceKind, bucket?: ManagementDueBucket) => { setEvidenceBucket(bucket); setEvidenceKind(kind); };
  useEffect(() => { if (evidenceKind) evidenceRegion.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }, [evidenceKind, evidenceBucket]);
  const [report, setReport] = useState<ManagementReport | null>(null);
  const [loading, setLoading] = useState(canViewFinancials);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canViewFinancials) {
      setReport(null);
      setFailed(false);
      setLoading(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setReport(null); setFailed(false); setLoading(true);
    void getManagementReport(year, { signal: controller.signal }).then(next => {
      if (!active) return;
      if (next.organizationId !== organizationId) { setFailed(true); return; }
      setReport(next);
    }).catch(() => { if (active) setFailed(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [canViewFinancials, organizationId, revision, year]);

  const selected = report ? period === 'year' ? report.yearTotals : report.months[Number(period) - 1] : null;
  const previous = report ? period === 'year' ? report.previousYearTotals : report.previousMonths[Number(period) - 1] : null;
  const selectedBank = report?.bankPayments ? (period === 'year' ? report.bankPayments.yearTotals : report.bankPayments.months[Number(period) - 1]) : null;
  const previousBank = report?.bankPayments ? (period === 'year' ? report.bankPayments.previousYearTotals : report.bankPayments.previousMonths[Number(period) - 1]) : null;
  const periodLabel = period === 'year' ? `Jahresübersicht ${year}` : `${monthNames[Number(period) - 1]} ${year}`;
  const dueRow = report?.dueSchedule.find(row => row.key === evidenceBucket);
  const chartData = useMemo(() => report?.months.map((row, index) => ({ label: monthNames[index].slice(0, 3), billed: Number(row.billedNet), costs: Number(row.approvedCostsNet), billedExact: row.billedNet, costsExact: row.approvedCostsNet })) || [], [report]);

  return <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex-1 basis-80">
        <p className="text-sm font-medium text-primary dark:text-teal-300">Geschäftsführung</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl tracking-tight">Ihre Firma in Zahlen</h1>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">Monat, Jahr und Vorjahr – aus den zentral gespeicherten Belegen Ihrer Firma.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canViewFinancials ? (
          <Button
            type="button"
            variant={numbersHidden ? 'default' : 'outline'}
            onClick={() => setNumbersHidden(prev => !prev)}
            aria-label={numbersHidden ? 'Finanzzahlen und bezahlte Rechnungen einblenden' : 'Finanzzahlen und bezahlte Rechnungen ausblenden'}
          >
            {numbersHidden ? <Eye className="mr-2 h-4 w-4" /> : <EyeOff className="mr-2 h-4 w-4" />}
            {numbersHidden ? 'Finanzzahlen einblenden' : 'Finanzzahlen ausblenden'}
          </Button>
        ) : null}
        <Button variant="outline" disabled={loading} onClick={() => setRevision(value => value + 1)}><RefreshCw className="mr-2 h-4 w-4" />Aktualisieren</Button>
      </div>
    </header>

    <DraftRecoveryBanner />
    <PersonalDashboardPanel />
    <PersonalAgenda />
    <CompanyWorkAndCapacityPanel organizationId={organizationId} viewerId={userId} />

    <details className="rounded-xl border bg-card p-4">
      <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-medium">
        <span className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Sichtbarkeit &amp; Berechtigung für Finanzzahlen (bezahlte Rechnungen &amp; Umsätze)
        </span>
        <span className="text-xs text-muted-foreground">
          {policy.scope === 'admin_only'
            ? 'Nur Geschäftsführung (ADMIN)'
            : policy.scope === 'allowlist'
              ? `Nur freigegebene Personen (${policy.allowedEmailsOrIds.length})`
              : 'Geschäftsführung & Management'}
        </span>
      </summary>
      <div className="mt-4 space-y-4 border-t pt-4 text-sm">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Legen Sie fest, wer die Zahlen für bezahlte Rechnungen, Umsätze, offene Posten und Auswertungen sehen darf. Personen ohne diese Freigabe sehen nur ihre Aufgaben, Projekte und Kapazitäten.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">
            Wer darf Rechnungs- und Finanzzahlen sehen?
            <select
              aria-label="Berechtigungsgruppe für Finanzzahlen"
              className="block h-10 w-full rounded-md border bg-background px-3 text-sm font-normal"
              value={policy.scope}
              onChange={e => updatePolicy({ scope: e.target.value as FinanceVisibilityScope })}
            >
              <option value="all_managers">Geschäftsführung &amp; Management (ADMIN + MANAGER)</option>
              <option value="admin_only">Streng vertraulich: Nur Geschäftsführung (ADMIN)</option>
              <option value="allowlist">Nur bestimmte freigegebene Personen (E-Mail-Liste)</option>
            </select>
          </label>
          <div className="flex flex-col justify-end space-y-1.5">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={policy.maskNumbersByDefault}
                onChange={e => {
                  const checked = e.target.checked;
                  updatePolicy({ maskNumbersByDefault: checked });
                  setNumbersHidden(checked);
                }}
              />
              Finanzzahlen beim Öffnen standardmäßig verdecken (Besprechungs-Schutz)
            </label>
            <p className="text-xs text-muted-foreground">
              Schützt Umsätze und bezahlte Rechnungen vor fremden Blicken am Bildschirm.
            </p>
          </div>
        </div>
        {policy.scope === 'allowlist' ? (
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            <label className="block text-xs font-medium">
              Freigegebene E-Mail-Adressen oder Benutzer-IDs (kommagetrennt)
              <input
                type="text"
                aria-label="Freigegebene Personen für Finanzzahlen"
                className="mt-1 block h-10 w-full rounded-md border bg-background px-3 text-sm font-normal"
                value={allowlistInput}
                onChange={e => {
                  setAllowlistInput(e.target.value);
                  const list = e.target.value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
                  updatePolicy({ allowedEmailsOrIds: list });
                }}
                placeholder="z.B. admin@bauplan.local, buchhaltung@bauplan.local"
              />
            </label>
            <p className="text-xs text-muted-foreground">
              Aktuell angemeldet als: <span className="font-medium text-foreground">{userEmail || userId || 'Unbekannt'}</span> ({canViewFinancials ? 'Finanzzugriff erlaubt' : 'Kein Finanzzugriff'})
            </p>
          </div>
        ) : null}
      </div>
    </details>

    {!canViewFinancials ? (
      <div role="status" className="flex items-start gap-3 rounded-xl border bg-muted/30 p-5 text-sm">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
        <div>
          <p className="font-medium">Finanzkennzahlen &amp; bezahlte Rechnungen sind geschützt</p>
          <p className="mt-1 text-muted-foreground">
            Die Umsatzzahlen, bezahlten Rechnungen und offenen Posten sind nur für ausdrücklich berechtigte Personen freigegeben. Ihre Projekt-, Aufgaben- und Kapazitätsübersichten stehen Ihnen oben vollständig zur Verfügung.
          </p>
        </div>
      </div>
    ) : numbersHidden ? (
      <div role="status" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-muted/30 p-5 text-sm">
        <div className="flex items-start gap-3">
          <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
          <div>
            <p className="font-medium">Finanzzahlen &amp; bezahlte Rechnungen sind aktuell ausgeblendet (Sichtschutz aktiv)</p>
            <p className="mt-1 text-muted-foreground">
              Klicken Sie auf „Finanzzahlen einblenden“, um bezahlte Rechnungen, Umsätze und Auswertungen anzuzeigen.
            </p>
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setNumbersHidden(false)}>
          <Eye className="mr-2 h-4 w-4" />Jetzt anzeigen
        </Button>
      </div>
    ) : (
      <>
        <div className="flex flex-wrap items-end gap-4 rounded-xl border bg-card p-4">
          <label className="space-y-1 text-sm font-medium">Jahr<select aria-label="Auswertungsjahr" className="block h-11 min-w-24 rounded-md border border-muted-foreground/60 bg-card px-3" value={year} onChange={event => setYear(Number(event.target.value))}>{Array.from({ length: currentYear - 1999 }, (_, index) => currentYear - index).map(value => <option key={value}>{value}</option>)}</select></label>
          <label className="w-40 min-w-0 max-w-full space-y-1 text-sm font-medium">Zeitraum<select aria-label="Auswertungszeitraum" className="block h-11 w-full max-w-full rounded-md border border-muted-foreground/60 bg-card px-3" value={period} onChange={event => setPeriod(event.target.value)}><option value="year">Jahresübersicht</option>{monthNames.map((name, index) => <option value={index + 1} key={name}>{name}</option>)}</select></label>
          <Button type="button" variant="outline" onClick={() => { setYear(currentMonth === 1 ? currentYear - 1 : currentYear); setPeriod(String(currentMonth === 1 ? 12 : currentMonth - 1)); }}>Letzter voller Monat</Button>
          <p className="max-w-prose text-xs leading-relaxed text-muted-foreground">Netto-Auswertung; offene Kundenrechnungen separat brutto. Keine Vermischung von Bestellungen, Kosten und Bankbewegungen.</p>
        </div>
        {loading ? <div role="status" className="flex items-center gap-3 rounded-xl border p-6 text-sm"><Loader2 className="h-5 w-5 animate-spin" />Firmendaten werden geprüft und geladen…</div> : null}
        {failed ? <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/50 p-5 text-sm"><AlertCircle className="h-5 w-5 shrink-0 text-destructive" /><div><p className="font-medium">Auswertung momentan nicht verfügbar.</p><p className="mt-1 text-muted-foreground">Bitte Verbindung und Berechtigung prüfen und erneut aktualisieren. Es werden keine Ersatz-, Beispiel- oder Teilzahlen angezeigt.</p></div></div> : null}
        {report && selected && previous ? <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><h2 className="text-xl font-semibold">{periodLabel}</h2><p className="text-xs text-muted-foreground">{report.organizationName} · Daten bis {date(report.periodCutoffDate)}</p></div>
          {report.year === year && (period === 'year' || `${year}-${period.padStart(2, '0')}` <= report.periodCutoffDate.slice(0, 7)) &&
            <ManagementDownloads key={`${year}:${period}:${report.generatedAt}`} report={report} periodLabel={periodLabel}
              month={period === 'year' ? undefined : Number(period)} selected={selected} previous={previous} bank={selectedBank} />}
          {report.quality.excludedCurrencyCount > 0 ? <p role="status" className="rounded-lg border border-amber-600/40 bg-amber-500/10 p-4 text-sm">Euro-Teilübersicht: {report.quality.excludedCurrencyCount} {report.quality.excludedCurrencyCount === 1 ? 'Fremdwährungsbeleg ist' : 'Fremdwährungsbelege sind'} ausgeschlossen. Die Werte sind kein vollständiges Firmenergebnis.</p> : null}
          {period !== 'year' && `${year}-${period.padStart(2, '0')}` > report.periodCutoffDate.slice(0, 7) ? <p role="status" className="rounded-lg border bg-muted/30 p-4 text-sm">Dieser Monat liegt noch in der Zukunft. Es werden keine Prognosewerte als Ist-Zahlen dargestellt.</p> : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Metric title="Fakturiert netto" value={selected.billedNet} note={`${selected.billedCount} ${selected.billedCount === 1 ? 'Rechnung' : 'Rechnungen'} · ohne Entwürfe`} previous={previous.billedNet} onEvidence={() => openEvidence('billed')} />
            {selectedBank ? (
              <Metric
                title="Bezahlte Rechnungen (Eingang)"
                value={selectedBank.customerReceipts}
                note="Bestätigte Kundenzahlungen im Zeitraum"
                previous={previousBank?.customerReceipts}
              />
            ) : null}
            <Metric title="Freigegebene Eingangsrechnungen" value={selected.approvedCostsNet} note={`${selected.approvedCostsCount} ${selected.approvedCostsCount === 1 ? 'Beleg' : 'Belege'} · netto, einmal gezählt`} previous={previous.approvedCostsNet} onEvidence={() => openEvidence('costs')} />
            <Metric title="Belegsaldo netto" value={selected.documentBalanceNet} note="Fakturiert minus Eingangsrechnungen. Kein Gewinn." />
            <Metric title="Offene Kundenrechnungen" value={report.currentOpenItems.openReceivablesGross} note={`${report.currentOpenItems.openReceivablesCount} ${report.currentOpenItems.openReceivablesCount === 1 ? 'Rechnung' : 'Rechnungen'} · brutto, aktueller Stand ${date(report.asOfDate)}`} onEvidence={() => openEvidence('open')} />
          </div>
          {report.bankPayments && <ManagementBankPaymentsPanel key={`${year}:${period}`} organizationId={organizationId}
            summary={report.bankPayments} year={year} month={period === 'year' ? undefined : Number(period)}
            cutoff={report.periodCutoffDate} previousCutoff={report.previousPeriodCutoffDate} onRefreshOverview={() => setRevision(value => value + 1)} />}
          <Card><CardHeader className="space-y-2"><CardTitle className="text-lg">Was jetzt Aufmerksamkeit braucht</CardTitle><p className="text-sm text-muted-foreground">Aus gespeicherten Belegen abgeleitet, keine KI-Schätzung.</p></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
            <Fact title={`${report.currentOpenItems.overdueReceivablesCount} ${report.currentOpenItems.overdueReceivablesCount === 1 ? 'überfällige Kundenrechnung' : 'überfällige Kundenrechnungen'}`} text={`${money(report.currentOpenItems.overdueReceivablesGross)} brutto · Fälligkeit überschritten, noch nicht als bezahlt markiert.`} href="/invoices" link="Rechnungen prüfen" />
            <Fact title={`${selected.reviewCount} ${selected.reviewCount === 1 ? 'Eingangsrechnung' : 'Eingangsrechnungen'} in Prüfung`} text={`${money(selected.reviewNet)} netto im Zeitraum · noch nicht in freigegebenen Kosten enthalten.`} />
            <Fact title={`${selected.draftCount} ${selected.draftCount === 1 ? 'Rechnungsentwurf' : 'Rechnungsentwürfe'}`} text={`${money(selected.draftNet)} netto im Zeitraum · noch nicht fakturiert.`} href="/invoices" link="Entwürfe prüfen" />
            <Fact title="Freigegebene Lieferantenrechnungen offen" text={`${money(report.currentOpenItems.openSupplierNet)} Belegwert netto · ${report.currentOpenItems.openSupplierCount} ${report.currentOpenItems.openSupplierCount === 1 ? 'Beleg' : 'Belege'}. Zahlreste stehen in den Belegdetails.`} />
            {report.customerCredits?<Fact title="Kundenguthaben aus Stornos" text={`${money(report.customerCredits.grossAmount)} brutto aus ${report.customerCredits.count} Belegen zur Erstattung vorgemerkt. Rückzahlungsnachweise sind gesondert zu führen.`} href="/invoices" link="Stornobelege prüfen"/>:null}
          </CardContent></Card>
          <ManagementDuePanel rows={report.dueSchedule} asOfDate={report.asOfDate} onEvidence={openEvidence} />
          {evidenceKind ? <div ref={evidenceRegion} className="scroll-mt-4"><ManagementEvidencePanel key={`${year}:${period}:${evidenceKind}:${evidenceBucket ?? 'all'}:${report.generatedAt}`} organizationId={organizationId} year={year} month={period === 'year' ? undefined : Number(period)} kind={evidenceKind} dueBucket={evidenceBucket}
            expectedAmount={evidenceKind === 'billed' ? selected.billedNet : evidenceKind === 'costs' ? selected.approvedCostsNet : evidenceKind === 'supplier_open' ? dueRow?.supplierNet ?? report.currentOpenItems.openSupplierNet : dueRow?.receivablesGross ?? report.currentOpenItems.openReceivablesGross}
            expectedCount={evidenceKind === 'billed' ? selected.billedCount : evidenceKind === 'costs' ? selected.approvedCostsCount : evidenceKind === 'supplier_open' ? dueRow?.supplierCount ?? report.currentOpenItems.openSupplierCount : dueRow?.receivablesCount ?? report.currentOpenItems.openSupplierCount}
            onClose={() => setEvidenceKind(null)} onRefreshOverview={() => setRevision(value => value + 1)} /></div> : null}
          <Card><CardHeader className="space-y-2"><CardTitle className="text-lg">Jahresverlauf {year}</CardTitle><p className="text-sm text-muted-foreground">Fakturiert und freigegebene Eingangsrechnungen, jeweils netto. Fehlende Kostenarten sind hier nicht enthalten.</p></CardHeader><CardContent className="space-y-4">
            <div className="flex flex-wrap gap-5 text-sm"><span className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-primary" />Fakturiert</span><span className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-slate-500" />Eingangsrechnungen</span></div>
            <div role="img" aria-label={`Jahresverlauf ${year}. Exakte Monatswerte stehen in der aufklappbaren Tabelle.`} className="h-64 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 10, right: 5, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" /><XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} axisLine={false} tickLine={false} interval="preserveStartEnd" /><YAxis width={60} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickFormatter={value => `${new Intl.NumberFormat('de-DE', { notation: 'compact' }).format(Number(value))} €`} axisLine={false} tickLine={false} /><Tooltip formatter={(_value, name, entry) => [money(name === 'billed' ? entry.payload.billedExact : entry.payload.costsExact), name === 'billed' ? 'Fakturiert netto' : 'Eingangsrechnungen netto']} contentStyle={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: 8, color: 'hsl(var(--foreground))' }} cursor={{ fill: 'hsl(var(--muted))' }} /><Bar dataKey="billed" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} /><Bar dataKey="costs" fill="#64748b" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
            <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">Exakte Monatswerte anzeigen</summary><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><caption className="sr-only">Monatswerte {year}, alle Beträge netto in Euro</caption><thead><tr className="border-b"><th className="py-3 text-left">Monat</th><th className="p-3 text-right">Fakturiert</th><th className="p-3 text-right">Eingangsrechnungen</th><th className="py-3 text-right">Belegsaldo</th></tr></thead><tbody>{report.months.map((row, index) => <tr className="border-b last:border-0" key={row.month}><th scope="row" className="py-3 text-left font-medium"><button type="button" className="rounded underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setPeriod(String(index + 1))}>{monthNames[index]}</button></th><td className="p-3 text-right tabular-nums">{money(row.billedNet)}</td><td className="p-3 text-right tabular-nums">{money(row.approvedCostsNet)}</td><td className="p-3 text-right tabular-nums">{money(row.documentBalanceNet)}</td></tr>)}</tbody></table></div></details>
          </CardContent></Card>
          <Card><CardHeader className="space-y-2"><CardTitle className="text-lg">Kleine BWA · vorläufige Belegübersicht</CardTitle><p className="max-w-prose text-sm leading-relaxed text-muted-foreground">Noch keine vollständige BWA: Eingangsrechnungen sind nicht automatisch Materialverbrauch. Löhne, Bestände und weitere Buchungen fehlen. Deshalb wird kein Betriebsergebnis ausgewiesen.</p></CardHeader><CardContent className="space-y-4">
            <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><caption className="mb-3 text-left text-xs text-muted-foreground">{periodLabel} · Vorjahr maximal bis {date(report.previousPeriodCutoffDate)} · alle Werte netto</caption><thead><tr className="border-b"><th className="py-3 text-left">Kennzahl</th><th className="p-3 text-right">Zeitraum</th><th className="py-3 text-right">Vorjahr</th></tr></thead><tbody>
              <BwaRow title="Fakturiert · aktuelle Belegstände" field="billedNet" selected={selected} previous={previous} />
              <BwaRow title="Freigegebene Eingangsrechnungen" field="approvedCostsNet" selected={selected} previous={previous} />
              <BwaRow title="Belegsaldo · kein Betriebsergebnis" field="documentBalanceNet" selected={selected} previous={previous} />
              {['Materialverbrauch / Bestandsveränderung', 'Personal / Lohnnebenkosten', 'Raumkosten / sonstige Kostenarten', 'Abschreibungen / Zinsen / Ertragsteuern', 'Betriebsergebnis'].map(name => <tr className="border-b last:border-0" key={name}><th scope="row" className="py-3 pr-4 text-left font-normal">{name}</th><td className="p-3 text-right text-muted-foreground">Nicht verfügbar</td><td className="py-3 text-right text-muted-foreground">Nicht verfügbar</td></tr>)}
            </tbody></table></div>
            <p className="rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">Bestellvolumen im Zeitraum: {money(selected.ordersNet)} netto. Offene Kundenposten berücksichtigen zentral erfasste Teilzahlungen. Bei Lieferanten stehen die Zahlreste je Rechnung in den Belegdetails.</p>
          </CardContent></Card>
          <details className="rounded-xl border bg-card p-4"><summary className="cursor-pointer text-sm font-medium">Datenbasis und Grenzen verstehen</summary><div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground"><p>Quelle: zentrale Firmendatenbank. Rechnungsdatum bzw. Eingangsrechnungsdatum bestimmt den Monat. Entwürfe, Stornos, abgelehnte Eingangsrechnungen und zukünftige Belege werden nicht als Ist-Werte berücksichtigt.</p><p>Vorjahreswerte sind bei einem laufenden Jahr auf denselben Kalendertag begrenzt. Spätere Statusänderungen können auch frühere Monatswerte ändern; es gibt noch keine abgeschlossene Buchungsperiode.</p><p>{report.quality.excludedCurrencyCount} Fremdwährungsbelege ausgeschlossen{report.quality.excludedCurrencies.length ? ` (${report.quality.excludedCurrencies.join(', ')})` : ''}; {report.quality.futureDocumentCount} zukünftig datierte Belege ausgeschlossen. Keine erfundenen Wechselkurse.</p><p>Für eine belastbare BWA fehlen noch: {report.quality.missingSources.join(' · ')}.</p><p>Geladen am {new Date(report.generatedAt).toLocaleString('de-DE')} · keine automatische Prognose.</p></div></details>
        </> : null}
      </>
    )}
  </main>;
}

function Metric({ title, value, note, previous, onEvidence }: { title: string; value: string; note: string; previous?: string; onEvidence?: () => void }) {
  const change = previous ? percentage(value, previous) : null;
  return <Card className="min-w-0"><CardContent className="space-y-3 p-5"><h3 className="text-sm font-medium leading-relaxed text-muted-foreground">{title}</h3><p className="break-words text-2xl font-semibold tracking-tight tabular-nums">{money(value)}</p><p className="text-xs leading-relaxed text-muted-foreground">{note}</p>{previous !== undefined ? <p className="border-t pt-3 text-xs leading-relaxed">Vorjahr: {money(previous)} · {change ?? 'keine Prozentbasis'}</p> : null}{onEvidence ? <Button variant="outline" size="sm" aria-label={`Belege: ${title}`} onClick={onEvidence}>Belege ansehen</Button> : null}</CardContent></Card>;
}
function Fact({ title, text, href, link }: { title: string; text: string; href?: string; link?: string }) {
  return <div className="space-y-2 rounded-lg border p-4"><h3 className="text-sm font-semibold">{title}</h3><p className="text-sm leading-relaxed text-muted-foreground">{text}</p>{href ? <Link className="inline-block text-sm font-medium text-primary dark:text-teal-300 underline underline-offset-4" to={href}>{link}</Link> : null}</div>;
}
function BwaRow({ title, field, selected, previous }: { title: string; field: 'billedNet' | 'approvedCostsNet' | 'documentBalanceNet'; selected: ManagementTotals; previous: ManagementTotals }) {
  return <tr className="border-b"><th scope="row" className="py-3 pr-4 text-left font-medium">{title}</th><td className="p-3 text-right font-medium tabular-nums">{money(selected[field])}</td><td className="py-3 text-right tabular-nums">{money(previous[field])}</td></tr>;
}
