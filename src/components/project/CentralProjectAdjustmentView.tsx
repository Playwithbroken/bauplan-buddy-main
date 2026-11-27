import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { useAuth } from '@/contexts/AuthContext';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { formatReportCents, formatReportMoney } from '@/domain/reportMoney';
import { ApiError } from '@/services/apiClient';
import { getProjectCostReport } from '@/services/api/projectCosts.api';
import { addCostAdjustment, adjustmentCategories, cancelCostAdjustment, editCostAdjustment, getCostAdjustments, isAdjustmentCategory,
  type AdjustmentCategory, type AdjustmentReport, type AdjustmentSection, type AdjustmentValues, type CostAdjustment } from '@/services/api/projectCostAdjustments.api';

type Props = { projectId: string; organizationId: string };
type Editor = { kind: 'add' } | { kind: 'edit' | 'cancel'; entry: CostAdjustment };
const cents = (value: string) => BigInt(value.replace('.', ''));
function addedMoney(first: string, second: string) {
  return formatReportCents(cents(first) + cents(second));
}

export default function CentralProjectAdjustmentView(props: Props) {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (!isAuthenticated || isLoading || !user?.id || user.organizationId !== props.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER'].includes(user.role)) {
    return <p role="alert">Für manuelle Projektkosten ist ein aktives Führungskonto dieser Firma erforderlich.</p>;
  }
  return <DialogAccountProvider organizationId={user.organizationId} userId={user.id}>
    <AdjustmentContent key={`${props.organizationId}/${user.id}/${user.role}/${props.projectId}`} {...props} />
  </DialogAccountProvider>;
}

function AdjustmentContent({ projectId, organizationId }: Props) {
  const [report, setReport] = useState<AdjustmentReport | null>(null);
  const [purchaseNet, setPurchaseNet] = useState<string | null>(null);
  const [purchaseFailed, setPurchaseFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    setReport(null); setPurchaseNet(null); setFailed(false); setPurchaseFailed(false);
    void getCostAdjustments(projectId, organizationId, { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setReport(data);
    }).catch(() => { if (!request.signal.aborted) setFailed(true); });
    void getProjectCostReport(projectId, organizationId, { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setPurchaseNet(data.totals.find(item => item.currency === 'EUR')?.approvedNet ?? '0.00');
    }).catch(() => { if (!request.signal.aborted) setPurchaseFailed(true); });
    return () => request.abort();
  }, [projectId, organizationId, revision]);

  const visible = report?.entries.filter(row => showCancelled || row.cancelledAt === null) ?? [];
  const sectionNames = new Map(report?.sections?.map(section => [section.id, section.name]));
  return <section aria-label="Manuelle Kosten des Bauvorhabens" className="dialog-container min-w-0 space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">Manuelle Kosten</h3>
        <p className="max-w-prose text-sm text-muted-foreground">Zusätzliche Kosten und Korrekturen für dieses Bauvorhaben. Bereits in Einkaufsbelegen enthaltene Beträge bitte nur als Differenz erfassen.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={!report && !failed} onClick={() => { setNotice(''); setRevision(value => value + 1); }}>Aktualisieren</Button>
        {report?.canWrite && <Button type="button" onClick={() => setEditor({ kind: 'add' })}>Eintrag hinzufügen</Button>}
      </div>
    </header>
    {notice && <p role="status" className="rounded-md border bg-muted/20 p-3 text-sm">{notice}</p>}
    {failed ? <p role="alert" className="text-sm text-destructive">Manuelle Kosten konnten nicht geladen werden. Bitte aktualisieren.</p>
      : !report ? <p role="status" className="text-sm">Manuelle Kosten werden geladen …</p> : <>
        <dl className="grid gap-3 dialog-md:grid-cols-3">
          <CostTotal name="Einkaufsbelege netto" amount={purchaseNet === null ? purchaseFailed ? 'Nicht verfügbar' : 'Wird geladen …' : formatReportMoney(purchaseNet)} />
          <CostTotal name="Manuelle Beträge netto" amount={formatReportMoney(report.netAmount)} />
          <CostTotal name="Einkauf und manuelle Beträge" amount={purchaseNet === null ? 'Ausstehend' : addedMoney(purchaseNet, report.netAmount)} />
        </dl>
        <p className="text-xs text-muted-foreground">Die Summe umfasst diese beiden Kostenquellen in EUR. Arbeitskosten stehen im Reiter „Arbeitszeiten“. Rechnungen und Bankbuchungen bleiben als eigene Nachweise erhalten.</p>
        {!report.canWrite && <p className="text-sm text-muted-foreground">Dieses Bauvorhaben ist archiviert oder storniert. Die Einträge können eingesehen werden.</p>}
        <label className="flex min-h-9 w-fit items-center gap-2 text-sm"><input data-autosave-ignore type="checkbox" className="size-4" checked={showCancelled}
          onChange={event => setShowCancelled(event.target.checked)} /> Stornierte Einträge anzeigen</label>
        {visible.length ? <ul className="max-h-[28rem] space-y-2 overflow-auto" aria-label="Kosteneinträge">
          {visible.map(entry => <li key={entry.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0 flex-1 basis-52 [overflow-wrap:anywhere]">
              <p className="font-medium">{entry.description}</p>
              <p className="text-xs text-muted-foreground">{entry.costDate.split('-').reverse().join('.')} · {adjustmentCategories[entry.category]}
                {entry.reference && ` · ${entry.reference}`}</p>
              <p className="text-xs text-muted-foreground">{entry.sectionId ? sectionNames.get(entry.sectionId) : 'Gesamtes Bauvorhaben'}</p>
              {entry.changeReason && <p className="mt-1 text-xs text-muted-foreground">{entry.cancelledAt ? 'Storniert' : 'Geändert'} · {entry.changeReason}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={entry.cancelledAt ? 'tabular-nums line-through' : 'font-semibold tabular-nums'}>{formatReportMoney(entry.netAmount)}</span>
              {report.canWrite && !entry.cancelledAt && <>
                <Button type="button" variant="outline" size="sm" aria-label={`Bearbeiten: ${entry.description}`} onClick={() => setEditor({ kind: 'edit', entry })}>Bearbeiten</Button>
                <Button type="button" variant="ghost" size="sm" aria-label={`Stornieren: ${entry.description}`} onClick={() => setEditor({ kind: 'cancel', entry })}>Stornieren</Button>
              </>}
            </div>
          </li>)}
        </ul> : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Keine {showCancelled ? '' : 'aktiven '}manuellen Einträge.</p>}
        {editor && <AdjustmentEditor key={editor.kind === 'add' ? 'add' : `${editor.kind}/${editor.entry.id}/${editor.entry.version}`}
          projectId={projectId} organizationId={organizationId} editor={editor} today={report.asOfDate} sections={report.sections} onClose={() => setEditor(null)}
          onSaved={() => {
            setNotice(editor.kind === 'cancel' ? 'Eintrag storniert und aus der Summe entfernt.' : 'Manuelle Kosten zentral gespeichert.');
            setEditor(null); setRevision(value => value + 1);
          }} />}
      </>}
  </section>;
}

function CostTotal({ name, amount }: { name: string; amount: string }) {
  return <div className="min-w-0 rounded-lg border p-3">
    <dt className="text-sm text-muted-foreground">{name}</dt><dd className="mt-1 break-words text-xl font-semibold tabular-nums">{amount}</dd>
  </div>;
}

type EditorFields = {
  costDate: string; category: AdjustmentCategory; description: string; reference: string; amount: string; direction: 'add' | 'subtract'; reason: string;
  sectionId?: string;
  request: { body: string; key: string } | null;
};
function isEditorFields(value: unknown): value is EditorFields {
  if (!value || typeof value !== 'object') return false;
  const field = value as EditorFields;
  return typeof field.costDate === 'string' && field.costDate.length <= 10 && isAdjustmentCategory(field.category)
    && typeof field.description === 'string' && field.description.length <= 240
    && typeof field.reference === 'string' && field.reference.length <= 120 && typeof field.amount === 'string' && field.amount.length <= 18
    && (field.direction === 'add' || field.direction === 'subtract') && typeof field.reason === 'string' && field.reason.length <= 500
    && (field.sectionId === undefined || (typeof field.sectionId === 'string' && /^(?:[A-Za-z0-9][A-Za-z0-9._:-]{0,127})?$/.test(field.sectionId)))
    && (field.request === null || !!field.request && typeof field.request.body === 'string' && field.request.body.length <= 1600
      && typeof field.request.key === 'string' && /^[a-z0-9-]{36}$/.test(field.request.key));
}

function AdjustmentEditor({ projectId, organizationId, editor, today, sections, onClose, onSaved }: Props & {
  editor: Editor; today: string; sections?: AdjustmentSection[]; onClose: () => void; onSaved: () => void;
}) {
  const entry = editor.kind === 'add' ? null : editor.entry;
  const cancellation = editor.kind === 'cancel';
  const [fields, setFields] = useState<EditorFields>(() => ({
    costDate: entry?.costDate ?? today, category: entry?.category ?? 'MATERIAL', description: entry?.description ?? '',
    reference: entry?.reference ?? '', amount: entry?.netAmount.replace(/^-/, '').replace('.', ',') ?? '',
    direction: entry?.netAmount.startsWith('-') ? 'subtract' : 'add', reason: '', request: null, sectionId: entry?.sectionId ?? '',
  }));
  const formId = useId();
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const draft = useScopedFormDraft(`cost-adjustment:${projectId}:${editor.kind}:${entry?.id ?? 'new'}:${entry?.version ?? 0}`, true, fields, value => {
    if (!isEditorFields(value)) return false;
    setFields({ ...value, sectionId: value.sectionId ?? entry?.sectionId ?? '' });
    return true;
  });
  useEffect(() => () => active.current?.abort(), []);

  const amount = /^(0|[1-9]\d{0,11})(?:[,.](\d{1,2}))?$/.exec(fields.amount.trim());
  const selectedSection = fields.sectionId ?? '';
  const validSection = !selectedSection || sections?.some(section => section.id === selectedSection);
  const validValues = amount && /[1-9]/.test(amount[0]) && fields.description.trim()
    && /^20\d{2}-\d{2}-\d{2}$/.test(fields.costDate) && fields.costDate <= today && validSection;
  const validReason = editor.kind === 'add' || fields.reason.trim().length >= 5;
  const canSave = !busy && (cancellation || validValues) && validReason;
  const submit = async () => {
    if (!canSave || active.current) return;
    const request = new AbortController();
    active.current = request; setFailed(''); setBusy(true);
    const options = { signal: request.signal };
    try {
      if (cancellation) await cancelCostAdjustment(editor.entry, fields.reason.trim(), options);
      else if (amount) {
        const values: AdjustmentValues = {
          costDate: fields.costDate, category: fields.category, description: fields.description.trim(), reference: fields.reference.trim() || null,
          netAmount: `${fields.direction === 'subtract' ? '-' : ''}${amount[1]}.${(amount[2] ?? '').padEnd(2, '0')}`,
        };
        if (selectedSection) values.sectionId = selectedSection;
        else if (editor.kind === 'edit' && entry?.sectionId) values.sectionId = null;
        if (editor.kind === 'edit') await editCostAdjustment(editor.entry, values, fields.reason.trim(), options);
        else {
          const body = JSON.stringify(values);
          const identity = { body, key: fields.request?.key ?? crypto.randomUUID() };
          setFields(current => ({ ...current, request: identity }));
          await addCostAdjustment(projectId, organizationId, { ...values, requestKey: identity.key }, options);
        }
      }
      if (request.signal.aborted) return;
      draft.clear(); onSaved();
    } catch (error) {
      if (!request.signal.aborted) {
        const status = error instanceof ApiError ? error.statusCode : null;
        setFailed(status === 409 ? 'Der Stand hat sich geändert oder das Bauvorhaben ist gesperrt. Bitte schließen und die Liste aktualisieren.'
          : status === 422 ? 'Der Bauabschnitt ist nicht verfügbar. Bitte schließen und die Liste aktualisieren.'
            : 'Speichern wurde nicht bestätigt. Bitte Eingaben und Verbindung prüfen.');
      }
    } finally {
      active.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  };

  const title = cancellation ? 'Kosteneintrag stornieren' : entry ? 'Manuelle Kosten bearbeiten' : 'Manuelle Kosten hinzufügen';
  return <DocumentDialog open onOpenChange={open => { if (!open && !active.current) onClose(); }} title={title}
    description={cancellation ? 'Der Betrag wird aus der Nachkalkulation entfernt. Der Eintrag bleibt in der Historie sichtbar.' : 'Der Betrag wirkt auf die Nachkalkulation dieses Bauvorhabens.'}
    busy={busy} dirty={draft.dirty} cancelLabel="Schließen" footer={
      <Button type="submit" form={formId} disabled={!canSave}>{cancellation ? 'Eintrag stornieren' : 'Eintrag speichern'}</Button>
    }>
    <form id={formId} className="dialog-container space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <FormDraftNotice draft={draft} />
      {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
      {cancellation && entry && <p className="break-words text-sm font-medium">{entry.description} · {formatReportMoney(entry.netAmount)}</p>}
      <fieldset disabled={busy} className="grid min-w-0 gap-3 dialog-sm:grid-cols-2" data-autosave-ignore>
        {!cancellation && <>
          <label className="space-y-1 text-sm">Kostenart
            <select className="h-10 w-full rounded-md border bg-background px-2" value={fields.category}
              onChange={event => { const selected = event.target.value; if (isAdjustmentCategory(selected)) setFields({ ...fields, category: selected }); }}>
              {Object.entries(adjustmentCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Datum<Input type="date" min="2000-01-01" max={today} value={fields.costDate}
            onChange={event => setFields({ ...fields, costDate: event.target.value })} required /></label>
          <label className="space-y-1 text-sm">Wirkung
            <select className="h-10 w-full rounded-md border bg-background px-2" value={fields.direction}
              onChange={event => setFields({ ...fields, direction: event.target.value === 'subtract' ? 'subtract' : 'add' })}>
              <option value="add">Kosten hinzufügen</option><option value="subtract">Kosten abziehen</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">Betrag netto (EUR)<Input inputMode="decimal" maxLength={18} placeholder="z. B. 35,50"
            value={fields.amount} onChange={event => setFields({ ...fields, amount: event.target.value })} required /></label>
          {(sections?.length || selectedSection) ? <label className="space-y-1 text-sm dialog-sm:col-span-2">Bauabschnitt (optional)
            <select className="h-10 w-full min-w-0 rounded-md border bg-background px-2" value={selectedSection}
              onChange={event => setFields({ ...fields, sectionId: event.target.value })}>
              <option value="">Gesamtes Bauvorhaben</option>
              {!validSection && <option value={selectedSection}>Bisherige Auswahl ist nicht verfügbar</option>}
              {sections?.map(section => <option key={section.id} value={section.id}>{section.name}</option>)}
            </select>
          </label> : null}
          <label className="space-y-1 text-sm dialog-sm:col-span-2">Beschreibung<Input maxLength={240} value={fields.description}
            onChange={event => setFields({ ...fields, description: event.target.value })} required /></label>
          <label className="space-y-1 text-sm dialog-sm:col-span-2">Belegreferenz (optional)<Input maxLength={120} value={fields.reference}
            onChange={event => setFields({ ...fields, reference: event.target.value })} /></label>
        </>}
        {editor.kind !== 'add' && <label className="space-y-1 text-sm dialog-sm:col-span-2">{cancellation ? 'Stornogrund' : 'Änderungsgrund'}
          <Input minLength={5} maxLength={500} value={fields.reason} onChange={event => setFields({ ...fields, reason: event.target.value })} required />
        </label>}
      </fieldset>
    </form>
  </DocumentDialog>;
}
