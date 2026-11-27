import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { useAuth } from '@/contexts/AuthContext';
import { useFormChanges } from '@/hooks/useFormChanges';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { quotesApi, type Quote, type CreateQuoteRevisionInput } from '@/services/api/quotes.api';

type Props = { quoteId: string; open: boolean; onOpenChange: (open: boolean) => void; onCreated: (quoteId: string) => void };
type Recovery = { quoteId: string; expectedUpdatedAt: string; reason: string; key: string; submitted: boolean };
const validReason = (value: string) => Boolean(value.trim()) && value.trim().length <= 500 && !Array.from(value).some(character => {
  const code = character.charCodeAt(0);
  return code <= 0x1f || code === 0x7f || code === 0x85 || code === 0x2028 || code === 0x2029;
});

export function QuoteRevisionDialog(props: Props) {
  const { user, hasRole } = useAuth();
  if (!props.open) return null;
  if (!hasRole(['ADMIN', 'MANAGER'])) return <DocumentDialog open onOpenChange={props.onOpenChange} title="Angebotsrevision" description="Revisionen benötigen die Freigabe einer berechtigten Leitung." footer={null}><p role="alert">Keine Berechtigung zum Anlegen einer Revision.</p></DocumentDialog>;
  return <DialogAccountProvider key={`${user?.organizationId}:${user?.id}:${props.quoteId}`} organizationId={user?.organizationId} userId={user?.id}><LoadRevision {...props} /></DialogAccountProvider>;
}

function LoadRevision(props: Props) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true; setQuote(null); setError('');
    quotesApi.getById(props.quoteId).then(value => {
      if (!value || value.id !== props.quoteId || !Number.isFinite(Date.parse(value.updatedAt))) throw new Error('quote_response_invalid');
      if (alive) setQuote(value);
    }).catch(() => { if (alive) setError('Der zentrale Angebotsstand konnte nicht geladen werden. Es wurde keine Revision angefordert.'); });
    return () => { alive = false; };
  }, [props.quoteId, attempt]);
  if (!quote) return <DocumentDialog open onOpenChange={props.onOpenChange} title="Angebotsrevision" description="Der aktuelle Originalbeleg wird geprüft." footer={null}>{error ? <><p role="alert">{error}</p><Button onClick={() => setAttempt(value => value + 1)}>Erneut laden</Button></> : <p role="status">Angebot wird geladen…</p>}</DocumentDialog>;
  if (quote.nextRevision) return <DocumentDialog open onOpenChange={props.onOpenChange} title={`${quote.number} – ersetzt`} description="Das Original bleibt unverändert als Historie erhalten." footer={<Button onClick={() => { props.onCreated(quote.nextRevision!.targetQuoteId); props.onOpenChange(false); }}>Revision öffnen</Button>}><p>Eine Revision ist bereits vorhanden: {quote.nextRevision.targetNumber}. Es wird kein zweiter Entwurf angelegt.</p></DocumentDialog>;
  if (quote.revisable !== true || quote.linkedProjectId) return <DocumentDialog open onOpenChange={props.onOpenChange} title={`${quote.number} – geschützt`} description="Dieser Beleg kann nicht als Angebotsrevision ersetzt werden." footer={null}><p>Freie Entwürfe bitte direkt bearbeiten. Angenommene Angebote, Auftragsbestätigungen und Projektbelege benötigen einen separaten Nachtrag; das Original wird nicht verändert.</p></DocumentDialog>;
  return <CreateRevision {...props} quote={quote} key={`${quote.id}:${quote.updatedAt}`} />;
}

function CreateRevision({ quote, onOpenChange, onCreated }: Props & { quote: Quote }) {
  const [reason, setReason] = useState('');
  const [key, setKey] = useState<string>(() => crypto.randomUUID());
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [central, setCentral] = useState<Quote | null>(null);
  const busy = useRef(false); const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const recovery: Recovery = { quoteId: quote.id, expectedUpdatedAt: quote.updatedAt, reason, key, submitted };
  const changes = useFormChanges(recovery);
  const draft = useScopedFormDraft(`quote-revision:${quote.id}`, true, recovery, value => {
    if (!value || typeof value !== 'object' || busy.current) return false;
    const saved = value as Recovery;
    if (saved.quoteId !== quote.id || saved.expectedUpdatedAt !== quote.updatedAt || typeof saved.reason !== 'string' || !validReason(saved.reason) || typeof saved.key !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(saved.key) || typeof saved.submitted !== 'boolean') return false;
    setReason(saved.reason); setKey(saved.key); setSubmitted(saved.submitted); return true;
  });
  const create = async () => {
    if (busy.current || !validReason(reason) || draft.available || (central && (central.nextRevision || !central.revisable || central.updatedAt !== quote.updatedAt))) return;
    busy.current = true; setSaving(true); setSubmitted(true); setError('');
    const payload: CreateQuoteRevisionInput = { expectedUpdatedAt: quote.updatedAt, reason: reason.trim(), idempotencyKey: key, confirmation: 'CREATE_QUOTE_REVISION' };
    let result: Quote | null = null;
    try {
      result = await quotesApi.createRevision(quote.id, payload);
      if (!result?.id || result.id === quote.id || result.customerId !== quote.customerId || result.previousRevision?.sourceQuoteId !== quote.id || result.previousRevision?.sourceVersion !== quote.updatedAt || result.previousRevision?.reason !== payload.reason) throw new Error('quote_revision_creation_unconfirmed');
    } catch (failure) {
      if (alive.current) {
        const code = failure && typeof failure === 'object' ? `${(failure as { code?: string; message?: string }).code ?? ''} ${(failure as Error).message ?? ''}` : '';
        setError(code.includes('quote_revision_already_exists') ? 'Eine Revision ist bereits vorhanden. Bitte den zentralen Stand prüfen.' : code.includes('quote_revision_conflict') ? 'Das Original wurde inzwischen geändert. Bitte den zentralen Stand prüfen; Ihre Begründung bleibt erhalten.' : code.includes('quote_revision_not_allowed') || code.includes('quote_dispatch_pending') ? 'Der Beleg ist inzwischen gebunden oder wird gerade versendet. Bitte den zentralen Stand prüfen.' : 'Die Erstellung wurde nicht bestätigt. Ihre Begründung bleibt erhalten. Erneut bestätigen verwendet dieselbe Anfrage und legt keine zweite Revision an.');
      }
      result = null;
    } finally { busy.current = false; if (alive.current) setSaving(false); }
    if (result && alive.current) {
      const savedRecovery: Recovery = { ...recovery, submitted: true };
      draft.clear(savedRecovery); changes.markSaved(savedRecovery);
      onOpenChange(false); onCreated(result.id);
    }
  };
  const checkCentral = async () => {
    if (busy.current) return;
    busy.current = true; setChecking(true);
    try {
      const current = await quotesApi.getById(quote.id);
      if (!current || current.id !== quote.id || !Number.isFinite(Date.parse(current.updatedAt))) throw new Error('quote_response_invalid');
      if (alive.current) setCentral(current);
    } catch { if (alive.current) setError('Der zentrale Stand konnte nicht geprüft werden. Ihre Begründung bleibt erhalten.'); }
    finally { busy.current = false; if (alive.current) setChecking(false); }
  };
  const unavailable = Boolean(central && (central.nextRevision || !central.revisable || central.updatedAt !== quote.updatedAt));
  return <DocumentDialog open onOpenChange={onOpenChange} title="Neue Angebotsrevision" description={`Original ${quote.number} · neuer Entwurf, kein Versand.`} busy={saving || checking} dirty={changes.dirty || draft.dirty} autosaveKey={`quote-revision:${quote.id}`} cancelLabel={draft.available ? 'Schließen' : 'Abbrechen'} footer={draft.available ? null : <Button type="button" disabled={saving || checking || unavailable || !validReason(reason)} onClick={() => void create()}>{saving ? 'Revision wird angelegt…' : submitted ? 'Erneut bestätigen' : 'Revision anlegen'}</Button>}>
    <FormDraftNotice draft={draft} />
    {draft.available ? <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">Bitte zuerst den Zwischenentwurf wiederherstellen oder verwerfen. Bei unbestätigter Erstellung stellt Wiederherstellen dieselbe Anfrage wieder her.</p> : null}
    <div className="min-w-0 rounded-lg border bg-muted/30 p-4 text-sm space-y-2 [overflow-wrap:anywhere]"><p>Positionen, Nachlässe, Zuschläge und die gespeicherte Briefvorlage werden in den neuen Entwurf übernommen.</p><p>Mit dem Anlegen wird das Original als ersetzt markiert. Es kann dann nicht mehr angenommen, weiterverarbeitet oder erneut versendet werden. Das versendet noch keine E-Mail und erstellt weder eine Auftragsbestätigung noch eine Rechnung.</p></div>
    <label className="grid min-w-0 gap-2 text-sm font-medium">Änderungsgrund<Input value={reason} maxLength={500} disabled={saving || checking || submitted || Boolean(draft.available)} onChange={event => { if (!busy.current && !submitted && !draft.available) setReason(event.target.value); }} placeholder="Zum Beispiel: Leistungsumfang nach Kundenrücksprache geändert" /></label>
    {submitted && <p className="text-sm text-muted-foreground">Die angeforderte Begründung ist für sichere Wiederholungen gesperrt. Bei unklarem Ergebnis zuerst den zentralen Stand prüfen.</p>}
    {(error || submitted) && <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">{error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}<Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal [overflow-wrap:anywhere]" disabled={saving || checking} onClick={() => void checkCentral()}>{checking ? 'Stand wird geprüft…' : 'Zentralen Stand prüfen'}</Button></div>}
    {central && <div role="status" className="min-w-0 rounded-lg border p-4 text-sm space-y-3 [overflow-wrap:anywhere]">{central.nextRevision ? <><p>Revision {central.nextRevision.targetNumber} ist bereits vorhanden. Ihre Begründung wurde nicht überschrieben.</p><Button type="button" className="h-auto min-h-11 max-w-full whitespace-normal [overflow-wrap:anywhere]" onClick={() => { onOpenChange(false); onCreated(central.nextRevision!.targetQuoteId); }}>Vorhandene Revision öffnen</Button></> : <p>{unavailable ? 'Das Original hat sich geändert oder ist inzwischen gebunden. Bitte den Dialog schließen und den neuen Stand prüfen. Ihre Begründung bleibt zwischengesichert.' : 'Der Originalstand ist unverändert; keine Revision gefunden. Sie können dieselbe Anfrage erneut bestätigen.'}</p>}</div>}
  </DocumentDialog>;
}
