import { useEffect, useId, useRef, useState } from 'react';
import { isProjectPlanAmount, type ProjectCostBasis } from '../../../backend/common/src/projectCostPlan';
import { directCostCents, projectCostBasis, reportCents as cents, sameCostBasis } from '@/domain/projectCostBasis';
import { formatReportCents, formatReportMoney } from '@/domain/reportMoney';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { ApiError } from '@/services/apiClient';
import { confirmQuoteBudget, getProjectCostPlan, saveProjectCostPlan, type ProjectCostPlan } from '@/services/api/projectCostPlan.api';
import { getProjectCostReport } from '@/services/api/projectCosts.api';
import { getProjectLaborReport } from '@/services/api/projectLabor.api';
import { getCostAdjustments } from '@/services/api/projectCostAdjustments.api';

type Props = { projectId: string; organizationId: string; basis: ProjectCostBasis | null; refreshToken: number };
type EditorKind = 'BUDGET' | 'FORECAST' | 'QUOTE_BUDGET';
const stamp = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' });

export default function CentralProjectCostPlan({ projectId, organizationId, basis, refreshToken }: Props) {
  const [plan, setPlan] = useState<ProjectCostPlan | null>(null);
  const [error, setError] = useState(false);
  const [editor, setEditor] = useState<EditorKind | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    setPlan(null); setError(false);
    void getProjectCostPlan(projectId, organizationId, { signal: request.signal })
      .then(data => { if (!request.signal.aborted) setPlan(data); })
      .catch(() => { if (!request.signal.aborted) setError(true); });
    return () => request.abort();
  }, [projectId, organizationId, refreshToken, attempt]);

  const budgetLeft = basis && plan?.budget ? cents(plan.budget.amount) - directCostCents(basis) : null;
  const currentForecast = basis && plan?.forecast && sameCostBasis(basis, plan.forecast.basis)
    ? directCostCents(basis) + cents(plan.forecast.amount) : null;
  const variance = currentForecast !== null && plan?.budget ? currentForecast - cents(plan.budget.amount) : null;
  return <section aria-label="Kostenbudget und Prognose" className="space-y-3 rounded-lg border p-4">
    <header className="flex flex-wrap items-start justify-between gap-2">
      <h4 className="text-base font-semibold leading-6">Kostenbudget und Prognose</h4>
      {plan?.canWrite && <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setEditor('BUDGET')}>{plan.budget ? 'Budget ändern' : 'Budget festlegen'}</Button>
        {plan.budget && <Button type="button" size="sm" disabled={!basis} onClick={() => setEditor('FORECAST')}>{plan.forecast ? 'Restkosten neu bestätigen' : 'Restkosten bestätigen'}</Button>}
      </div>}
    </header>
    {!plan && (error ? <div className="space-y-2"><p role="status" className="text-sm">Der Kostenplan konnte nicht geladen werden.</p>
      <Button type="button" size="sm" variant="outline" onClick={() => setAttempt(value => value + 1)}>Kostenplan erneut laden</Button></div>
      : <p role="status" className="text-sm text-muted-foreground">Kostenplan wird geladen …</p>)}
    {plan && <>
      {plan.quoteProposal && <div className="space-y-2 rounded-md border p-3 text-sm [overflow-wrap:anywhere]">
        <p><span className="font-semibold">Sollkosten aus Angebot {plan.quoteProposal.quoteNumber}</span>
          {plan.quoteProposal.amount !== null && <> · <span className="font-semibold tabular-nums">{formatReportMoney(plan.quoteProposal.amount)}</span></>}</p>
        {plan.quoteProposal.amount === null ? <p className="text-muted-foreground">
          Für {plan.quoteProposal.coveredCount} von {plan.quoteProposal.positionCount} Positionen sind Sollkosten vorhanden. Für ein Kostenbudget aus dem Angebot brauchen alle Positionen eine Kalkulationsgrundlage.
        </p> : plan.canWrite && !plan.budget && <Button type="button" size="sm" variant="outline" className="h-auto min-h-9 whitespace-normal"
          onClick={() => setEditor('QUOTE_BUDGET')}>Als erstes Kostenbudget übernehmen</Button>}
      </div>}
      {plan.budget ? <dl className="grid gap-3 text-sm dialog-sm:grid-cols-2 dialog-md:grid-cols-4">
        <Metric label="Bestätigtes Kostenbudget" value={formatReportMoney(plan.budget.amount)} />
        <Metric label="Budget minus Istkosten" value={budgetLeft === null ? 'Ausstehend' : formatReportCents(budgetLeft)} />
        <Metric label="Voraussichtliche Gesamtkosten" value={currentForecast === null ? 'Ausstehend' : formatReportCents(currentForecast)} />
        <Metric label="Prognose minus Budget" value={variance === null ? 'Ausstehend' : formatReportCents(variance)} over={variance !== null && variance > 0n} />
      </dl> : <p className="text-sm text-muted-foreground">Für dieses Bauvorhaben ist noch kein EUR-Nettokostenbudget bestätigt.</p>}
      {plan.forecast && basis && currentForecast === null
        ? <p role="status" className="rounded-md border bg-muted/40 p-3 text-sm">Istkosten oder offene Bestellwerte haben sich geändert. Bitte die Restkosten erneut prüfen und bestätigen.</p>
        : plan.budget && !basis
          ? <p role="status" className="text-sm text-muted-foreground">Für die Prognose müssen die Kostenquellen mit gleichem Stichtag verfügbar sein.</p>
          : plan.budget && !plan.forecast && <p className="text-sm text-muted-foreground">Bestätigen Sie den erwarteten Restbetrag für die Prognose.</p>}
      {plan.budget && <details className="text-sm">
        <summary className="w-fit cursor-pointer font-medium">Bestätigte Planwerte</summary>
        <ul className="mt-2 space-y-1 break-words text-muted-foreground">
          <li>Budget vom {stamp.format(new Date(plan.budget.confirmedAt))} · {plan.budget.reason}</li>
          {plan.budget.quoteBasis && <li>Angebotskalkulation {plan.budget.quoteBasis.quoteNumber} · {plan.budget.quoteBasis.positionCount} Positionen</li>}
          {plan.forecast && <li>Restkosten vom {stamp.format(new Date(plan.forecast.confirmedAt))} · {formatReportMoney(plan.forecast.amount)} · {plan.forecast.reason}</li>}
        </ul>
      </details>}
      {plan.budget?.quoteBasis && <p className="text-xs text-muted-foreground">
        Das Budget aus dem Angebot enthält Gemeinkosten und Risikozuschläge. Die erfassten Istkosten umfassen Einkauf, interne Arbeitskosten und manuelle Beträge.
      </p>}
      {editor && <PlanEditor key={editor + plan.version} kind={editor} plan={plan} basis={basis}
        onClose={() => setEditor(null)} onSaved={next => {
          setPlan(current => ({ ...next, quoteProposal: next.quoteProposal === undefined ? current?.quoteProposal : next.quoteProposal }));
          setEditor(null);
        }} />}
    </>}
  </section>;
}

function Metric({ label, value, over }: { label: string; value: string; over?: boolean }) {
  return <div className="min-w-0 rounded-md bg-muted/35 p-2.5">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className={`mt-1 break-words font-semibold tabular-nums ${over ? 'text-amber-700 dark:text-amber-300' : ''}`}>{value}</dd>
  </div>;
}

function PlanEditor({ kind, plan, basis, onClose, onSaved }: { kind: EditorKind; plan: ProjectCostPlan; basis: ProjectCostBasis | null;
  onClose: () => void; onSaved: (plan: ProjectCostPlan) => void; }) {
  const forecast = kind === 'FORECAST';
  const quoteBudget = kind === 'QUOTE_BUDGET';
  const quote = quoteBudget ? plan.quoteProposal : null;
  const [amount, setAmount] = useState(() => (forecast ? plan.forecast?.amount : plan.budget?.amount)?.replace('.', ',') ?? '');
  const [reason, setReason] = useState(() => quote ? `Sollkosten aus Angebot ${quote.quoteNumber} geprüft` : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const formId = useId();
  const draft = useScopedFormDraft(`cost-plan:${plan.projectId}:${kind}:${plan.version}${quote ? ':' + quote.fingerprint : ''}`, true, { amount, reason }, value => {
    const saved = value as { amount?: unknown; reason?: unknown } | null;
    if (!saved || typeof saved.amount !== 'string' || saved.amount.length > 16 || typeof saved.reason !== 'string' || saved.reason.length > 500) return false;
    setAmount(saved.amount); setReason(saved.reason); return true;
  });
  useEffect(() => () => active.current?.abort(), []);

  const parts = /^(0|[1-9]\d{0,11})(?:[,.](\d{1,2}))?$/.exec(amount.trim());
  const normalized = parts ? `${parts[1]}.${(parts[2] ?? '').padEnd(2, '0')}` : null;
  const proposed = basis ? cents(basis.openOrderNet) + cents(basis.receivedUnbilledNet) : null;
  const proposal = proposed === null ? null : `${proposed / 100n}.${String(proposed % 100n).padStart(2, '0')}`;
  const canSave = (quoteBudget ? !!quote && quote.amount !== null && !plan.budget && plan.version === 0 : normalized !== null) &&
    reason.trim().length >= 5 && (!forecast || basis !== null) && !busy;
  const submit = async () => {
    if (!canSave || active.current) return;
    const request = new AbortController(); active.current = request;
    setBusy(true); setError('');
    try {
      const options = { signal: request.signal };
      if (kind === 'FORECAST' && basis) {
        const [purchase, labor, adjustments] = await Promise.all([
          getProjectCostReport(plan.projectId, plan.organizationId, options),
          getProjectLaborReport(plan.projectId, plan.organizationId, options),
          getCostAdjustments(plan.projectId, plan.organizationId, options),
        ]);
        if (request.signal.aborted) return;
        const latest = projectCostBasis({ purchase, labor, adjustments });
        if (!latest || !sameCostBasis(basis, latest)) {
          setError('Die Kostenbasis hat sich geändert. Bitte schließen, aktualisieren und die Restkosten erneut prüfen.');
          return;
        }
      }
      let next: ProjectCostPlan;
      if (quoteBudget && quote) {
        next = await confirmQuoteBudget(plan.projectId, plan.organizationId, quote, reason.trim(), options);
      } else {
        if (normalized === null) return;
        const base = { expectedVersion: plan.version, amount: normalized, reason: reason.trim() };
        next = await saveProjectCostPlan(plan.projectId, plan.organizationId,
          kind === 'FORECAST' && basis ? { ...base, kind, basis } : { ...base, kind: 'BUDGET', basis: null },
          options);
      }
      if (!request.signal.aborted) { draft.clear(); onSaved(next); }
    } catch (caught) {
      if (!request.signal.aborted) setError(caught instanceof ApiError && caught.statusCode === 409
        ? quoteBudget ? 'Das Angebot oder der Kostenplan hat sich geändert. Bitte schließen und aktualisieren.'
          : 'Der Kostenplan hat sich geändert oder das Bauvorhaben ist gesperrt. Bitte schließen und aktualisieren.'
        : 'Speichern wurde nicht bestätigt. Bitte prüfen Sie Eingaben und Verbindung.');
    } finally { active.current = null; if (!request.signal.aborted) setBusy(false); }
  };
  return <DocumentDialog open width="max-w-xl" title={quoteBudget ? 'Kostenbudget aus Angebot bestätigen' : forecast ? 'Restkosten bestätigen' : 'Kostenbudget bestätigen'}
    description={forecast ? 'Erfassen Sie alle erwarteten Kosten, die in den Istkosten noch fehlen. Dazu können offene Bestellungen und Stunden in Prüfung gehören.'
      : quoteBudget ? 'Prüfen Sie die Angebotskalkulation für das gesamte Bauvorhaben. Mit der Bestätigung wird daraus das erste Nettokostenbudget.'
        : 'Das bestätigte Nettobudget wird als Planwert für dieses Bauvorhaben gespeichert.'}
    onOpenChange={open => { if (!open && !active.current) onClose(); }} busy={busy} dirty={draft.dirty} cancelLabel="Schließen"
    footer={<Button type="submit" form={formId} disabled={!canSave}>Bestätigen und speichern</Button>}>
    <form id={formId} className="space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <FormDraftNotice draft={draft} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {quote?.amount != null && <div className="space-y-1 rounded-md border p-3 text-sm [overflow-wrap:anywhere]">
        <p>Angebot {quote.quoteNumber} · {quote.positionCount} kalkulierte Positionen</p>
        <p className="font-semibold tabular-nums">{formatReportMoney(quote.amount)} Sollkosten netto</p>
      </div>}
      {forecast && basis && <div className="space-y-2 rounded-md border p-3 text-sm">
        <p>Erfasste Istkosten {formatReportCents(directCostCents(basis))}</p>
        {isProjectPlanAmount(proposal) && proposed !== null && proposed > 0n && <>
          <p>Offene Bestellwerte als Orientierung {formatReportMoney(proposal)}. Ergänzen Sie bei Bedarf weitere erwartete Kosten.</p>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setAmount(proposal.replace('.', ','))}>Offene Bestellwerte übernehmen</Button>
        </>}
      </div>}
      <fieldset disabled={busy} data-autosave-ignore className="min-w-0 space-y-3">
        {!quoteBudget && <label className="block space-y-1 text-sm">{forecast ? 'Erwartete Restkosten netto (EUR)' : 'Kostenbudget netto (EUR)'}
          <Input inputMode="decimal" maxLength={16} required value={amount} onChange={event => setAmount(event.target.value)} />
        </label>}
        <label className="block space-y-1 text-sm">Begründung
          <Input minLength={5} maxLength={500} required value={reason} onChange={event => setReason(event.target.value)} />
        </label>
      </fieldset>
      {forecast && basis && normalized !== null && <p className="text-sm font-semibold">Prognose {formatReportCents(directCostCents(basis) + cents(normalized))}</p>}
    </form>
  </DocumentDialog>;
}
