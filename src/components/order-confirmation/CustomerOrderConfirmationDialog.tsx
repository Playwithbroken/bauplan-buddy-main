import { useCallback, useEffect, useRef, useState } from 'react';
import { quotesApi, type Quote } from '@/services/api/quotes.api';
import { customerOrderConfirmationApi, customerConfirmationError, type CustomerConfirmation } from '@/services/api/customerOrderConfirmationApi';
import { useAuth } from '@/contexts/AuthContext';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { DocumentTemplate } from '@/domain/documentTemplates';
import DocumentTemplateOverrideEditor from '@/components/settings/DocumentTemplateOverrideEditor';
import { documentAdjustmentLabel } from '@/domain/documentAdjustment';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const initialForm = (issueDate: string) => ({ issueDate, deliveryDate: '', paymentTerms: '', deliveryTerms: '', customerOrderNumber: '', customerReference: '', taxTreatment: 'STANDARD', taxRate: '19', taxNote: '', documentTemplate: undefined as DocumentTemplate | undefined });

export function CustomerOrderConfirmationDialog({ open, quoteId, onClose }: { open: boolean; quoteId?: string; onClose: () => void }) {
  const { user, hasRole } = useAuth(); const allowed = hasRole(['ADMIN', 'MANAGER']); const identity = `${user?.organizationId}:${user?.id}:${user?.role}:${quoteId}`;
  const identityRef = useRef(identity); identityRef.current = identity; const writing = useRef(false);
  const [quote, setQuote] = useState<Quote | null>(null); const [record, setRecord] = useState<CustomerConfirmation | null>(null);
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const [notice, setNotice] = useState(''); const checkVersion = useRef(0);
  const cancelChecks = useCallback(() => { checkVersion.current++; }, []);
  const [issueDate, setIssueDate] = useState(today()); const [deliveryDate, setDeliveryDate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState(''); const [deliveryTerms, setDeliveryTerms] = useState('');
  const [customerOrderNumber, setCustomerOrderNumber] = useState(''); const [customerReference, setCustomerReference] = useState('');
  const [taxTreatment, setTaxTreatment] = useState<'STANDARD' | 'REVERSE_CHARGE_13B'>('STANDARD'); const [taxRate, setTaxRate] = useState('19'); const [taxNote, setTaxNote] = useState(''); const [checked, setChecked] = useState(false);
  const taxRateValid = /^(?:0|[1-9]\d*)(?:[.,]\d{1,2})?$/.test(taxRate) && Number(taxRate.replace(',', '.')) <= 100;
  const missingTaxNote = taxTreatment === 'STANDARD' && taxRateValid && Number(taxRate.replace(',', '.')) === 0 && taxNote.trim().length < 3;
  const taxInputValid = taxRateValid && !missingTaxNote;
  const [documentTemplate, setDocumentTemplate] = useState<DocumentTemplate>();
  const form = { ...initialForm(issueDate), deliveryDate, paymentTerms, deliveryTerms, customerOrderNumber, customerReference, taxTreatment, taxRate, taxNote, documentTemplate };
  const [baseline, setBaseline] = useState(() => JSON.stringify(initialForm(issueDate)));
  const key = useRef(''); const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const defaults = initialForm(today()); setBaseline(JSON.stringify(defaults));
    let active = true; setQuote(null); setRecord(null); setDocumentTemplate(undefined); setLoading(true); setError(''); setBlocked(false); setChecked(false); key.current = crypto.randomUUID();
    setIssueDate(defaults.issueDate); setDeliveryDate(''); setPaymentTerms(''); setDeliveryTerms(''); setTaxTreatment('STANDARD'); setTaxRate('19'); setTaxNote('');
    setCustomerOrderNumber(''); setCustomerReference('');
    cancelChecks(); setNotice('');
    if (!open || !quoteId || !allowed) { setLoading(false); return () => { active = false; cancelChecks(); }; }
    void Promise.all([quotesApi.getById(quoteId), customerOrderConfirmationApi.list(quoteId)]).then(([nextQuote, records]) => { if (active) { setQuote(nextQuote); setRecord(records.find(entry => entry.quoteId === quoteId) || null); } }).catch(cause => { if (active) setError(customerConfirmationError(cause)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; cancelChecks(); };
  }, [open, identity, quoteId, allowed, cancelChecks]);
  const submit = async () => {
    if (!quote || record || !checked || !taxInputValid || loading || writing.current || blocked || !hasRole(['ADMIN', 'MANAGER'])) return;
    const startedFor = identity; writing.current = true; setSaving(true); setError(''); setNotice('');
    try {
      const saved = await customerOrderConfirmationApi.create({ quoteId: quote.id, expectedQuoteUpdatedAt: quote.updatedAt, issueDate, deliveryDate: deliveryDate || null, projectId: quote.linkedProjectId ?? null,
        ...(customerOrderNumber.trim() ? { customerOrderNumber: customerOrderNumber.trim() } : {}), ...(customerReference.trim() ? { customerReference: customerReference.trim() } : {}),
        documentTemplate, paymentTerms, deliveryTerms, taxTreatment, taxRate: taxTreatment === 'REVERSE_CHARGE_13B' ? 0 : Number(taxRate.replace(',', '.')), taxNote: taxNote.trim() || null, idempotencyKey: key.current, confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION' });
      if (identityRef.current === startedFor) setRecord(saved);
    } catch (cause) { if (identityRef.current === startedFor) { setError(customerConfirmationError(cause)); setBlocked(true); } }
    finally { writing.current = false; setSaving(false); }
  };
  const checkSaved = async () => {
    if (!open || !quoteId || !allowed || !blocked || writing.current) return;
    const startedFor = identity; const version = ++checkVersion.current;
    writing.current = true; setSaving(true); setError(''); setNotice('');
    try {
      const saved = (await customerOrderConfirmationApi.list(quoteId)).find(row => row.quoteId === quoteId);
      if (identityRef.current !== startedFor || checkVersion.current !== version) return;
      setRecord(saved || null); setBlocked(false); setChecked(false);
      if (!saved) setNotice('Noch keine Auftragsbestätigung gefunden. Bitte die Angaben vor einem erneuten Erstellen nochmals prüfen und bestätigen.');
    } catch { if (identityRef.current === startedFor && checkVersion.current === version) setError('Der gespeicherte Stand konnte nicht geladen werden. Bitte erneut prüfen. Die Erstellung bleibt gesperrt.'); }
    finally { writing.current = false; setSaving(false); }
  };
  const valid = quote?.status === 'accepted';
  const dirty = Boolean(quote && !record && JSON.stringify(form) !== baseline);
  return <DocumentDialog open={open} busy={saving} dirty={dirty} cancelLabel="Schließen"
    onOpenChange={next => { if (!next && !writing.current) onClose(); }}
    title="Kunden-Auftragsbestätigung aus Angebot"
    description="Entwurf aus dem Angebot erstellen – ohne E-Mail-Versand."
    footer={quote && !record && allowed ? <>{blocked ? <Button type="button" disabled={saving || loading} onClick={() => void checkSaved()}>Gespeicherten Stand prüfen</Button> : null}<Button type="button" disabled={!valid || !taxInputValid || !checked || saving || blocked || loading} onClick={() => void submit()}>{saving ? blocked ? 'Stand wird geprüft…' : 'Wird gespeichert…' : 'Auftragsbestätigung zentral erstellen'}</Button></> : null}>
    {!hasRole(['ADMIN', 'MANAGER']) ? <p role="alert">Für Kunden-Auftragsbestätigungen ist eine kaufmännische Berechtigung erforderlich.</p> : null}
    {loading ? <p role="status">Zentraler Angebotsstand wird geladen…</p> : null}{error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    {notice ? <p role="status" className="text-sm">{notice}</p> : null}
    {blocked ? <p className="text-sm">Der letzte Speicherversuch wurde nicht bestätigt. Der Beleg kann bereits gespeichert sein. Bitte zuerst den gespeicherten Stand prüfen.</p> : null}
    {record ? <div className="space-y-3"><p role="status">{record.number} ist zentral gespeichert ({record.status === 'DRAFT' ? 'Entwurf' : 'freigegeben / abgerechnet'}). Es wurde keine E-Mail versendet.</p><a className="text-primary underline" href="#/invoices?tab=confirmations">Auftragsbestätigung prüfen, freigeben und zur Rechnung übernehmen</a></div> : quote ? <fieldset disabled={saving || blocked} className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <p>{quote.number} · {quote.customerName} · {quote.projectName}</p><p className="text-sm text-muted-foreground">Positionen und Verkaufspreise werden aus dem zentralen Angebot übernommen. Firmen-, Rechnungs- und Lieferadresse werden als Belegstand gespeichert.</p>
      {quote.documentAdjustment ? <div className="space-y-1 rounded-md border p-3 text-sm"><p className="break-words">Belegkondition: {documentAdjustmentLabel(quote.documentAdjustment)}{quote.documentAdjustment.mode === 'fixed' ? ` · ${quote.documentAdjustment.value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} netto` : ''} · {quote.documentAdjustment.type === 'discount' ? 'Nachlass' : 'Zuschlag'}</p><p>Angebotssumme nach Anpassung: {quote.amount.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} netto.</p><p className="text-muted-foreground">Wird aus dem gespeicherten Angebot übernommen, nicht erneut auf die Einzelpreise angewendet.</p></div> : null}
      {!valid ? <p role="alert">Dieses Angebot ist noch nicht angenommen/freigegeben.</p> : null}
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3"><label className="min-w-0 text-sm">Belegdatum<Input type="date" value={issueDate} onChange={e => { setIssueDate(e.target.value); setChecked(false); }} /></label><label className="min-w-0 text-sm">Liefer-/Leistungstermin (optional)<Input type="date" value={deliveryDate} onChange={e => { setDeliveryDate(e.target.value); setChecked(false); }} /></label></div>
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3"><label className="min-w-0 text-sm">Bestellnummer des Kunden (optional)<Input maxLength={100} value={customerOrderNumber} onChange={e => { setCustomerOrderNumber(e.target.value); setChecked(false); }} /></label><label className="min-w-0 text-sm">Ihr Zeichen / Ansprechpartner (optional)<Input maxLength={150} value={customerReference} onChange={e => { setCustomerReference(e.target.value); setChecked(false); }} /></label></div>
      <p className="text-xs text-muted-foreground">Zum Beispiel die Bestellnummer und der Name Ihrer Kontaktperson beim Kunden. Beide Angaben stehen im PDF und werden automatisch in die daraus erstellte Rechnung übernommen.</p>
      <label className="block text-sm">Zahlungsbedingungen<Textarea maxLength={1000} value={paymentTerms} onChange={e => { setPaymentTerms(e.target.value); setChecked(false); }} /></label><label className="block text-sm">Lieferbedingungen<Textarea maxLength={1000} value={deliveryTerms} onChange={e => { setDeliveryTerms(e.target.value); setChecked(false); }} /></label>
      <label className="block text-sm">Steuerbehandlung<select aria-label="Steuerbehandlung der Auftragsbestätigung" className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={taxTreatment} onChange={e => { const value = e.target.value as typeof taxTreatment; setTaxTreatment(value); setTaxRate(value === 'STANDARD' ? '19' : '0'); setChecked(false); }}><option value="STANDARD">Standard-Umsatzsteuer</option><option value="REVERSE_CHARGE_13B">§ 13b – Steuerschuldnerschaft des Leistungsempfängers</option></select></label>
      <label className="block text-sm">Steuersatz (%)<Input inputMode="decimal" disabled={taxTreatment === 'REVERSE_CHARGE_13B'} value={taxRate} onChange={e => { setTaxRate(e.target.value); setChecked(false); }} /></label>
      {!taxRateValid ? <p className="text-sm text-destructive">Bitte einen Steuersatz zwischen 0 und 100 mit höchstens zwei Nachkommastellen angeben.</p> : null}
      <label className="block text-sm">Steuerhinweis (bei Standard 0 % erforderlich)<Input maxLength={500} value={taxNote} onChange={e => { setTaxNote(e.target.value); setChecked(false); }} /></label>
      {missingTaxNote ? <p className="text-sm text-destructive">Für 0 % ist ein zutreffender Steuerhinweis erforderlich. Bitte die Steuerbehandlung vor dem Erstellen prüfen.</p> : null}
      <DocumentTemplateOverrideEditor scopeKey={identity} kind="orderConfirmation" customerId={quote.customerId} value={documentTemplate} onChange={next => { setDocumentTemplate(next); setChecked(false); }} />
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />Angebotsstand, Kundenreferenzen, Konditionen und Steuerbehandlung sind geprüft. Nur einen Entwurf erstellen, nicht versenden.</label>
    </fieldset> : !loading && !error ? <p role="alert">Bitte ein echtes zentrales Angebot auswählen. Es wird kein lokaler Ersatzbeleg erstellt.</p> : null}
  </DocumentDialog>;
}
