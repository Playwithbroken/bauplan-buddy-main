import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DialogCancelButton } from '@/components/ui/dialog-safety';
import { useFormChanges } from '@/hooks/useFormChanges';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { readDefaultDocumentOrientation } from '@/domain/documentOrientation';
import { getReleasedInvoiceEmail, type InvoiceEmailDispatch, type InvoiceRecord, type QueueInvoiceEmailRequest } from '@/services/api/invoiceWorkflowApi';

type Props = {
  invoice: InvoiceRecord;
  cancellation?: {number:string;orientation:'portrait'|'landscape'};
  onClose: () => void;
  onSave: (input: QueueInvoiceEmailRequest) => Promise<InvoiceEmailDispatch | void>;
};

const createIdempotencyKey = () => typeof globalThis.crypto?.randomUUID === 'function'
  ? globalThis.crypto.randomUUID()
  : `invoice-email-${Date.now()}-${Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, '0')).join('')}`;

export function InvoiceEmailDialog({ invoice, cancellation, onClose, onSave }: Props) {
  const released=Boolean(cancellation||invoice.released||invoice.status==='released');
  const partial=Boolean(cancellation?.number.startsWith('ST-TEIL-'));
  const documentName=partial?'Teilstornorechnung':cancellation?'Stornorechnung':'Rechnung';
  const idempotencyKey = useRef(createIdempotencyKey());
  const inFlight = useRef(false);
  const [recipient, setRecipient] = useState(invoice.customerEmail ?? '');
  const [subject, setSubject] = useState(cancellation?`${documentName} ${cancellation.number}`:`Rechnung ${invoice.number}${invoice.projectName ? ` – ${invoice.projectName}` : ''}`);
  const [note, setNote] = useState('');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(()=>cancellation?.orientation??readDefaultDocumentOrientation());
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dispatch,setDispatch]=useState<InvoiceEmailDispatch|null>(null);
  const [available,setAvailable]=useState(false);
  const [reading,setReading]=useState(released);
  const [known,setKnown]=useState(false);
  const [checkedAt,setCheckedAt]=useState<number|null>(null);
  const readController=useRef<AbortController|null>(null);
  const changes = useFormChanges({ recipient, subject, note, orientation, confirmed });
  const invalidateConfirmation = () => setConfirmed(false);
  const readDispatch=useCallback(async()=>{
    if(readController.current||inFlight.current)return;
    const request=new AbortController();
    readController.current=request;
    setReading(true);
    setError(null);
    try{
      const state=await getReleasedInvoiceEmail(invoice.id,request.signal,cancellation?.number);
      if(request.signal.aborted)return;
      setDispatch(state.dispatch);
      setAvailable(state.available);
      setKnown(true);
      setCheckedAt(Date.now());
      setAttempted(Boolean(state.dispatch));
    }catch{
      if(!request.signal.aborted){setKnown(false);setError('Der Versandstand konnte nicht sicher geladen werden.');}
    }finally{
      if(readController.current===request)readController.current=null;
      if(!request.signal.aborted)setReading(false);
    }
  },[invoice.id,cancellation?.number]);
  useEffect(()=>{
    if(released)void readDispatch();
    return()=>{
      const request=readController.current;
      readController.current=null;
      request?.abort();
    };
  },[released,readDispatch]);
  const tracking=Boolean(released&&known&&!error&&dispatch&&(
    dispatch.status==='QUEUED'||dispatch.status==='SENDING'||dispatch.status==='FAILED'&&dispatch.nextAttemptAt
  ));
  useEffect(()=>{
    if(!tracking)return;
    const timer=window.setInterval(()=>{
      if(!document.hidden)void readDispatch();
    },5000);
    return()=>window.clearInterval(timer);
  },[tracking,readDispatch]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedRecipient = recipient.trim().toLowerCase();
    if (inFlight.current || attempted || (released&&(!known||reading||!available||dispatch))) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedRecipient) || normalizedRecipient.length > 254 || subject.trim().length > 200 || note.trim().length > 2_000 || !confirmed) {
      setError('Gültige E-Mail-Adresse angeben und den Versandauftrag ausdrücklich bestätigen.');
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      const envelope={recipient:normalizedRecipient,subject:subject.trim()||undefined,note:note.trim()||undefined,idempotencyKey:idempotencyKey.current};
      const saved=await onSave(cancellation?{...envelope,number:cancellation.number,orientation,
        confirmation:partial?'SEND_BOOKED_PARTIAL_CANCELLATION_EMAIL':'SEND_BOOKED_CANCELLATION_EMAIL'}
        :released?{...envelope,confirmation:'SEND_RELEASED_INVOICE_EMAIL'}:{...envelope,orientation,confirmation:'SEND_INVOICE_EMAIL'});
      if(released&&saved){setDispatch(saved);setCheckedAt(Date.now());}
      setAttempted(true);
      changes.markSaved();
    } catch (saveError) {
      setAttempted(true);
      setError(released?'Versandauftrag nicht bestätigt. Prüfe den gespeicherten Versandstand.':saveError instanceof Error ? saveError.message : 'Der Versandauftrag konnte nicht bestätigt werden. Bitte schließen und erneut versuchen.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const showForm=!released||(known&&available&&!dispatch);
  const statusText=dispatch&&{
    QUEUED:'Versand eingeplant',
    SENDING:'Versand läuft',
    SENT:'Vom Mailserver angenommen',
    FAILED:dispatch.nextAttemptAt?'Mailserver hat abgelehnt · neuer Versuch eingeplant':'Versand fehlgeschlagen',
    UNCERTAIN:'Annahme durch den Mailserver ungeklärt',
  }[dispatch.status];
  return <Dialog open busy={saving} dirty={changes.dirty&&!(released&&dispatch)} onOpenChange={(open) => { if (!open && !inFlight.current) onClose(); }}><DialogContent className="max-w-lg">
    <DialogHeader className="text-left">
      <DialogTitle>{cancellation?`${documentName} per E-Mail senden`:released?'Versand der freigegebenen Rechnung':'Rechnung per E-Mail senden'}</DialogTitle>
      <DialogDescription className="break-words">{cancellation
        ?`${cancellation.number} zur Rechnung ${invoice.number}. Der Versand enthält die PDF mit Firmenbriefpapier und die archivierte XRechnung.`
        :`${invoice.number}. ${released?'Der Versand verwendet die freigegebenen Originaldateien als PDF und XRechnung.':'Der Server erzeugt das PDF aus einem unveränderlichen Snapshot.'} Erst die Annahme durch den Mailserver setzt die Rechnung auf „Versendet“.`}</DialogDescription>
    </DialogHeader>
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      {released&&reading?<p role="status" className="text-sm">Versandstand wird geladen …</p>:null}
      {released&&known&&!available&&!dispatch?<p className="text-sm">{cancellation?'Der Versand von Stornorechnungen ist hier noch nicht aktiv.':'Der Versand freigegebener Rechnungen ist hier noch nicht aktiv.'}</p>:null}
      {released&&dispatch?<div role="status" aria-busy={reading} className="min-w-0 space-y-2 rounded-md border p-3 text-sm">
        {!known?<p className="text-xs text-muted-foreground">Zuletzt bestätigter Stand</p>:null}
        <p className="font-medium">{statusText}</p><p className="break-all">{dispatch.recipient}</p>
        <dl className="space-y-2">
          <div><dt className="text-muted-foreground">Auftrag vom</dt><dd>{new Date(dispatch.createdAt).toLocaleString('de-DE')}</dd></div>
          <div><dt className="text-muted-foreground">Versandversuche</dt><dd>{dispatch.attempts}</dd></div>
          {dispatch.nextAttemptAt?<div><dt className="text-muted-foreground">Nächster Versuch</dt><dd>{new Date(dispatch.nextAttemptAt).toLocaleString('de-DE')}</dd></div>:null}
          {dispatch.sentAt?<div><dt className="text-muted-foreground">Vom Mailserver angenommen am</dt><dd>{new Date(dispatch.sentAt).toLocaleString('de-DE')}</dd></div>:null}
        </dl>
        {checkedAt?<p className="text-xs text-muted-foreground">Zuletzt geprüft {new Date(checkedAt).toLocaleString('de-DE')}</p>:null}
        {tracking?<p className="text-xs text-muted-foreground">Der Versandstand wird automatisch aktualisiert.</p>:null}
        {dispatch.status==='UNCERTAIN'?<p>Bitte prüfe den Vorgang beim Mailserver. Es ist kein weiterer Versand eingeplant.</p>:null}
      </div>:null}
      {showForm?<fieldset disabled={saving || attempted || reading} className="space-y-3">
        <label className="block text-sm">Empfänger<Input aria-label="Rechnungs-E-Mail-Empfänger" type="email" maxLength={254} value={recipient} onChange={(event) => { setRecipient(event.target.value); invalidateConfirmation(); }} /></label>
        <label className="block text-sm">Betreff<Input aria-label="Rechnungs-E-Mail-Betreff" maxLength={200} value={subject} onChange={(event) => { setSubject(event.target.value); invalidateConfirmation(); }} /></label>
        <label className="block text-sm">Begleitnotiz<Input aria-label="Rechnungs-E-Mail-Begleitnotiz" maxLength={2_000} value={note} onChange={(event) => { setNote(event.target.value); invalidateConfirmation(); }} /></label>
        {!released||cancellation?<label className="block text-sm">PDF-Seitenformat<select aria-label="Rechnungs-PDF-Seitenformat" className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={orientation} onChange={(event) => { setOrientation(event.target.value as 'portrait' | 'landscape'); invalidateConfirmation(); }}><option value="portrait">Hochformat</option><option value="landscape">Querformat</option></select></label>:null}
        <label className="flex items-start gap-2 text-sm"><input className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" aria-label={partial?'Teilstornoversand bestätigen':cancellation?'Stornoversand bestätigen':'Rechnungsversand bestätigen'} type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Ich beauftrage den Versand dieser {documentName} an den genannten Empfänger.</span></label>
      </fieldset>:null}
      {!released?<p className="text-xs text-muted-foreground">Bei einer Störung bleibt der Auftrag nachvollziehbar und wird automatisch wiederholt. Ein Doppelklick erzeugt keinen doppelten Versand.</p>:null}
      {error ? <p role="alert" className="break-words text-sm text-destructive">{error}</p> : null}
      <DialogFooter>
        <DialogCancelButton variant="outline" disabled={saving} onCancel={onClose}>Schließen</DialogCancelButton>
        {released&&(!showForm||attempted||error)?<Button type="button" variant="outline" disabled={saving||reading} onClick={()=>void readDispatch()}>Versandstand prüfen</Button>:null}
        {showForm?<Button type="submit" disabled={saving||attempted||reading||(released&&!confirmed)}>{saving?'Wird eingeplant…':released?'PDF und XRechnung versenden':'PDF erstellen und Versand beauftragen'}</Button>:null}
      </DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
