import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { DocumentDialog } from './DocumentDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { invoiceEInvoiceDetailsApi as api, eInvoiceDetailsErrorMessage, type EInvoiceDetailsView } from '@/services/api/invoiceEInvoiceDetails.api';
import { parseInvoiceEInvoiceDetails } from '@/domain/invoiceEInvoiceDetails';
import { InvoicePresence, InvoicePresenceField } from './InvoicePresence';
const empty = { kind:'date',date:'',from:'',to:'',buyerReference:'',meansCode:'',includeElectronic:false,sellerEmail:'',buyerEmail:'',contactName:'',contactPhone:'',contactEmail:'' };
const toForm = (data:EInvoiceDetailsView) => {
  const serviceDefaults = data.serviceCompletedOn ? { date: data.serviceCompletedOn, to: data.serviceCompletedOn } : {};
  if (!data.details) return {...empty,...serviceDefaults};
  const form={...empty,...data.details.service,...serviceDefaults,buyerReference:data.details.buyerReference,meansCode:data.details.payment.meansCode};
  if (data.details.schemaVersion!==2) return form;
  const {sellerEndpoint,buyerEndpoint,sellerContact}=data.details.electronic;
  return {...form,includeElectronic:true,sellerEmail:sellerEndpoint.value,buyerEmail:buyerEndpoint.value,contactName:sellerContact.name,contactPhone:sellerContact.phone,contactEmail:sellerContact.email};
};
export function InvoiceEInvoiceDetailsDialog({invoiceId,number,onClose,onSaved}:{invoiceId:string;number:string;onClose:()=>void;onSaved:()=>void}) {
  const {user,hasRole}=useAuth(); const allowed=hasRole(['ADMIN','MANAGER']);
  const identity=`${user?.organizationId}:${user?.id}:${user?.role}:${allowed}:${invoiceId}`;
  const active=useRef(identity);active.current=identity; const generation=useRef(0),writing=useRef(false);
  const [data,setData]=useState<EInvoiceDetailsView|null>(null),[form,setForm]=useState({...empty}),[baseline,setBaseline]=useState(JSON.stringify(empty));
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reviewed,setReviewed]=useState(false),[revision,setRevision]=useState(0);
  const load = useCallback(async(check=false) => {
    const scope=identity,version=++generation.current; setLoading(true);setFailed(false);setError('');setNotice('');
    try { const next=await api.get(invoiceId); if(active.current!==scope||generation.current!==version)return; if(next.invoiceNumber!==number)throw new Error('Wrong invoice');
      const nextForm=toForm(next);setData(next);setForm(nextForm);setBaseline(JSON.stringify(nextForm));setUncertain(false);setReviewed(false);
      if(check)setNotice('Gespeicherter Stand geladen. Bitte die Angaben vor einer weiteren Änderung erneut prüfen.');
    } catch { if(active.current===scope&&generation.current===version){ if(check)setError('Der gespeicherte Stand konnte nicht geladen werden. Die Bearbeitung bleibt gesperrt.');else{setData(null);setFailed(true);} } }
    finally { if(active.current===scope&&generation.current===version)setLoading(false); }
  },[identity,invoiceId,number]);
  const cancel = useCallback(()=>{active.current='';generation.current++;},[]);
  useEffect(()=>{ active.current=identity;setData(null);setForm({...empty});setBaseline(JSON.stringify(empty));setUncertain(false);setReviewed(false);setError('');setNotice('');if(allowed)void load();else setLoading(false);return cancel;
  },[identity,allowed,revision,load,cancel]);
  const change=(patch:Partial<typeof empty>)=>{setForm(current=>({...current,...patch}));setReviewed(false);setNotice('');};
  const prepared=parseInvoiceEInvoiceDetails({schemaVersion:form.includeElectronic?2:1,service:form.kind==='date'?{kind:'date',date:form.date}:{kind:'period',from:form.from,to:form.to},buyerReference:form.buyerReference,payment:{meansCode:form.meansCode,iban:form.meansCode==='10'?null:data?.savedIban??null},
    ...(form.includeElectronic?{electronic:{sellerEndpoint:{scheme:'EM',value:form.sellerEmail},buyerEndpoint:{scheme:'EM',value:form.buyerEmail},sellerContact:{name:form.contactName,phone:form.contactPhone,email:form.contactEmail}}}:{})});
  const locked=busy||loading||uncertain||!data?.editable;
  const save=async()=>{
    if(!allowed||!data||locked||!prepared||!reviewed||writing.current)return;
    const scope=identity,version=++generation.current;writing.current=true;setBusy(true);setError('');setNotice('');
    try{const next=await api.save(invoiceId,prepared,data.version,crypto.randomUUID());if(active.current!==scope||generation.current!==version)return;if(next.invoiceNumber!==number)throw new Error('Wrong invoice');const nextForm=toForm(next);setData(next);setForm(nextForm);setBaseline(JSON.stringify(nextForm));setReviewed(false);onSaved();setNotice('Die Grunddaten sind gespeichert. Die Vorprüfung wird beim Zurückkehren neu geladen.');}
    catch(cause){if(active.current===scope&&generation.current===version){setUncertain(true);setReviewed(false);setError(eInvoiceDetailsErrorMessage(cause));}}
    finally{writing.current=false;setBusy(false);}
  };
  if(!allowed)return null;
  return <DocumentDialog open title={`E-Rechnung-Grunddaten · ${number}`} description="Leistung, Käuferreferenz, Zahlungsart und elektronische Kontaktdaten für diesen Beleg erfassen." cancelLabel="Zur Vorprüfung" busy={busy||loading&&uncertain} dirty={Boolean(data&&JSON.stringify(form)!==baseline)} onOpenChange={open=>{if(!open&&!writing.current)onClose();}}
    footer={uncertain?<Button disabled={busy||loading} onClick={()=>void load(true)}>Gespeicherten Stand prüfen</Button>:data?.editable?<Button disabled={locked||!prepared||!reviewed} onClick={()=>void save()}>Grunddaten speichern</Button>:null}>
    <InvoicePresence invoiceId={invoiceId} number={number} mode={data?.editable&&!loading&&!failed&&!uncertain?'editing':'viewing'}>
    <p className="rounded-lg border p-4 text-sm">Gespeicherte Leistungs-, Referenz-, Zahlungs- und Kontaktdaten werden in neuen PDF-Ausgaben berücksichtigt. Die endgültige XML-Ausgabe bleibt gesperrt. Einen unterstützten Entwurf können Sie in der Vorprüfung extern prüfen.</p>
    {loading?<p role="status">Grunddaten werden geladen …</p>:failed?<div role="alert"><p>Die Grunddaten konnten nicht geladen werden.</p><Button variant="outline" onClick={()=>setRevision(value=>value+1)}>Erneut laden</Button></div>:null}
    {error?<p role="alert" className="text-sm text-destructive">{error}</p>:null}{notice?<p role="status" className="text-sm">{notice}</p>:null}
    {uncertain?<p className="text-sm">Die Änderung kann bereits gespeichert sein. Bitte zuerst den gespeicherten Stand prüfen. Ihre Eingaben bleiben bis dahin erhalten.</p>:null}
    {data?<><p className="text-sm text-muted-foreground">{data.version?`Gespeicherte Version ${data.version}`:'Noch keine Grunddaten gespeichert'}</p>
      {!data.editable?<p role="status" className="text-sm">{data.lockedReason==='unsupported_currency'?'Diese Vorbereitung unterstützt derzeit EUR-Belege.':data.lockedReason==='dispatch_exists'?'Für diesen Beleg existiert bereits ein Versandauftrag. Die Grunddaten bleiben gesperrt.':'Der Beleg ist kein bearbeitbarer Rechnungsentwurf. Die Grunddaten bleiben gesperrt.'}</p>:null}
      <fieldset disabled={locked} className="min-w-0 space-y-5">
        <InvoicePresenceField field="service"><section className="min-w-0 space-y-3" aria-label="Leistungsangaben"><h3 className="text-base font-semibold">Leistung</h3>
          <label className="block space-y-2 text-sm">Art der Leistungsangabe<select aria-label="Art der Leistungsangabe" className="block h-11 w-full rounded-md border bg-background px-3" value={form.kind} onChange={e=>change({kind:e.target.value})}><option value="date">Leistungsdatum</option><option value="period">Leistungszeitraum</option></select></label>
          {form.kind==='date'?<label className="block space-y-2 text-sm">Leistungsdatum<Input type="date" readOnly={Boolean(data.serviceCompletedOn)} value={form.date} onChange={e=>change({date:e.target.value})}/></label>:<div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2"><label className="space-y-2 text-sm">Leistung von<Input type="date" max={data.serviceCompletedOn} value={form.from} onChange={e=>change({from:e.target.value})}/></label><label className="space-y-2 text-sm">Leistung bis<Input type="date" min={form.from} readOnly={Boolean(data.serviceCompletedOn)} value={form.to} onChange={e=>change({to:e.target.value})}/></label></div>}
          {data.serviceCompletedOn&&<p className="text-xs text-muted-foreground">Das Leistungsdatum stammt aus dem geprüften Abschlagsabzug.</p>}
        </section></InvoicePresenceField>
        <InvoicePresenceField field="buyer_reference"><label className="block space-y-2 text-sm">Käuferreferenz / Leitweg-ID<Input aria-label="Käuferreferenz / Leitweg-ID" maxLength={200} value={form.buyerReference} onChange={e=>change({buyerReference:e.target.value})}/><span className="block text-xs text-muted-foreground">Die vom Kunden mitgeteilte Referenz. Bestellnummer und Ansprechpartner sind eigene Belegangaben.</span></label></InvoicePresenceField>
        <InvoicePresenceField field="payment"><section className="space-y-3" aria-label="Zahlungsangaben"><h3 className="text-base font-semibold">Zahlung</h3><label className="block space-y-2 text-sm">Zahlungsart<select aria-label="Zahlungsart" className="block h-11 w-full rounded-md border bg-background px-3" value={form.meansCode} onChange={e=>change({meansCode:e.target.value})}><option value="">Bitte auswählen</option><option value="30">Überweisung</option><option value="58">SEPA-Überweisung</option><option value="10">Barzahlung</option></select></label>
          {form.meansCode&&form.meansCode!=='10'?<p className="break-all text-sm">{data.savedIban?`IBAN aus dem gespeicherten Beleg: ${data.savedIban}`:'Im gespeicherten Beleg fehlt eine gültige IBAN. Bitte die Belegangaben prüfen.'}</p>:null}
          <p className="text-xs text-muted-foreground">Die Zahlungsart erfasst keinen Zahlungseingang.</p>
        </section></InvoicePresenceField>
        <section className="min-w-0 space-y-4 rounded-lg border p-4" aria-label="Elektronische Rechnungsadressen und Kontaktstelle">
          <label className="flex min-h-11 items-start gap-3 text-sm font-medium"><input className="mt-0.5 h-5 w-5 !min-h-5 !min-w-5 shrink-0 !p-0 accent-primary" type="checkbox" checked={form.includeElectronic} disabled={data.details?.schemaVersion===2} onChange={e=>change({includeElectronic:e.target.checked})}/>Elektronische Rechnungsadressen und Kontaktstelle ergänzen</label>
          <p className="text-xs leading-relaxed text-muted-foreground">Diese Ergänzung unterstützt ausdrücklich vereinbarte E-Mail-Adressen. Andere Kennungen, etwa eine Peppol-Adresse, werden hier noch nicht unterstützt. Es wird keine E-Mail versendet.</p>
          {form.includeElectronic?<div className="min-w-0 space-y-5">
            <InvoicePresenceField field="electronic_addresses"><section className="min-w-0 space-y-3" aria-label="Elektronische Adressen"><h3 className="text-base font-semibold">Elektronische Rechnungsadressen</h3>
              <label className="block space-y-2 text-sm">Elektronische Absenderadresse · E-Mail<Input aria-label="Elektronische Absenderadresse · E-Mail" type="email" maxLength={254} value={form.sellerEmail} onChange={e=>change({sellerEmail:e.target.value})}/></label>
              <label className="block space-y-2 text-sm">Elektronische Empfängeradresse · E-Mail<Input aria-label="Elektronische Empfängeradresse · E-Mail" type="email" maxLength={254} value={form.buyerEmail} onChange={e=>change({buyerEmail:e.target.value})}/></label>
              <p className="text-xs text-muted-foreground">Bitte die für diesen Beleg vereinbarten Adressen eintragen. Firmen- und Kundenkontakt werden nicht automatisch übernommen.</p>
            </section></InvoicePresenceField>
            <InvoicePresenceField field="seller_contact"><section className="min-w-0 space-y-3" aria-label="Kontaktstelle für Rückfragen"><h3 className="text-base font-semibold">Ihre Kontaktstelle für Rückfragen</h3>
              <label className="block space-y-2 text-sm">Name oder Abteilung<Input aria-label="Name oder Abteilung" maxLength={200} value={form.contactName} onChange={e=>change({contactName:e.target.value})}/></label>
              <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2"><label className="min-w-0 space-y-2 text-sm">Telefon der Kontaktstelle<Input aria-label="Telefon der Kontaktstelle" type="tel" maxLength={50} value={form.contactPhone} onChange={e=>change({contactPhone:e.target.value})}/></label><label className="min-w-0 space-y-2 text-sm">E-Mail der Kontaktstelle<Input aria-label="E-Mail der Kontaktstelle" type="email" maxLength={254} value={form.contactEmail} onChange={e=>change({contactEmail:e.target.value})}/></label></div>
            </section></InvoicePresenceField>
            {data.details?.schemaVersion===2?<p className="text-xs text-muted-foreground">Die gespeicherten Kontaktdaten bleiben Bestandteil des Belegs. Änderungen werden als neue Version gespeichert.</p>:null}
            {!prepared?<p className="text-sm text-muted-foreground">Bitte alle Grunddaten sowie beide E-Mail-Adressen, Name oder Abteilung, Telefonnummer und Kontakt-E-Mail vollständig und gültig eintragen.</p>:null}
          </div>:null}
        </section>
        <label className="flex min-h-11 items-start gap-3 rounded-lg border p-4 text-sm"><input className="mt-0.5 h-5 w-5 !min-h-5 !min-w-5 shrink-0 !p-0 accent-primary" type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>{form.includeElectronic?'Alle Leistungs-, Referenz-, Zahlungs- und Kontaktdaten für diesen Beleg geprüft.':'Leistungsangaben, Käuferreferenz und Zahlungsart für diesen Beleg geprüft.'}</label>
      </fieldset></>:null}
    </InvoicePresence>
  </DocumentDialog>;
}
