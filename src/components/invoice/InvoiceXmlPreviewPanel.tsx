import {useCallback,useEffect,useRef,useState} from 'react';
import {useAuth} from '@/contexts/AuthContext';
import {Button} from '@/components/ui/button';
import {formatReportMoney} from '@/domain/reportMoney';
import {PublicInvoiceValidatorLink} from './PublicInvoiceValidatorLink';
import {InvoiceAdvanceReconciliationPanel} from './InvoiceAdvanceReconciliationPanel';
import {invoiceXmlPreviewApi as api,xmlPreviewError,type XmlPreviewState,type XmlDraftResult,type XmlArtifact,type XmlReleaseReadiness,type InvoiceReleaseState,type ReleaseOrientation} from '@/services/api/invoiceXmlPreview.api';
export function InvoiceXmlPreviewPanel({invoiceId,number,released=false,onReleased,onDraftRevised}:{invoiceId:string;number:string;released?:boolean;onReleased?:()=>void;onDraftRevised?:()=>void}){
  const {user,hasRole}=useAuth(),allowed=hasRole(['ADMIN','MANAGER']);
  const identity=`${user?.organizationId}:${user?.id}:${user?.role}:${allowed}:${invoiceId}`;
  const current=useRef(identity);current.current=identity;const generation=useRef(0),working=useRef(false),checkController=useRef<AbortController|null>(null);
  const [state,setState]=useState<XmlPreviewState|null>(null),[result,setResult]=useState<XmlDraftResult|null>(null),[loading,setLoading]=useState(true),[running,setRunning]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0),[saving,setSaving]=useState(false);
  const [reconciled,setReconciled]=useState<{scope:string;revised:boolean}|null>(null);
  const cancel=useCallback(()=>{generation.current++;checkController.current?.abort();},[]);
  useEffect(()=>{const scope=identity,version=++generation.current,controller=new AbortController();setState(null);setResult(null);setError('');setRunning(false);setLoading(allowed);
    if(allowed&&!released)void api.prepare(invoiceId,controller.signal).then(value=>{if(current.current!==scope||generation.current!==version)return;if(value.invoiceNumber!==number)throw new Error('invoice mismatch');setState(value);}).catch(()=>{if(current.current===scope&&generation.current===version)setError('Die Datengrundlage für den XML-Prüflauf konnte nicht geladen werden.');}).finally(()=>{if(current.current===scope&&generation.current===version)setLoading(false);});
    return()=>{controller.abort();cancel();};
  },[identity,invoiceId,number,allowed,revision,cancel,released]);
  const check=async()=>{if(!allowed||!state?.ready||!state.fingerprint||working.current||running)return;
    const scope=identity,version=++generation.current,controller=new AbortController();checkController.current=controller;working.current=true;setRunning(true);setResult(null);setError('');
    try{const next=await api.check(invoiceId,state.fingerprint,controller.signal);if(current.current!==scope||generation.current!==version)return;if(next.invoiceNumber!==number||next.detailsVersion!==state.detailsVersion)throw new Error('invoice mismatch');setResult(next);}
    catch(cause){if(current.current===scope&&generation.current===version){setResult(null);setState(null);setError(xmlPreviewError(cause));}}
    finally{working.current=false;if(current.current===scope&&generation.current===version)setRunning(false);}
  };
  if(!allowed)return null;
  if(released)return <InvoiceReleasePanel key={identity} invoiceId={invoiceId} number={number}/>;
  return <section aria-label="XML-Entwurfsprüfung" className="min-w-0 space-y-4 rounded-lg border p-4 text-sm">
    <div className="space-y-2"><h3 className="text-base font-semibold">XML-Entwurf extern prüfen</h3><p className="leading-relaxed text-muted-foreground">Der gespeicherte Entwurf wird als XRechnung-Testdatei aufgebaut und mit KoSIT geprüft. Der Beleg bleibt unverändert. Das Ergebnis gilt für die geladene Datenkopie und wird nicht gespeichert. Endgültige XML-Ausgabe und Versand bleiben gesperrt.</p></div>
    {loading?<p role="status">Datengrundlage für den XML-Prüflauf wird geladen …</p>:null}
    {state&&!state.ready?<details><summary className="min-h-11 cursor-pointer py-3 font-medium">Vor dem Prüflauf klären · {state.issues.length} Punkte</summary><ul className="space-y-2">{state.issues.map(issue=><li key={issue.code} className="rounded-md border p-3">{issue.message}</li>)}</ul></details>:null}
    {state?.issues.some(issue=>['final_advance_evidence_missing','final_advance_payment_changed'].includes(issue.code)) && <InvoiceAdvanceReconciliationPanel key={identity} invoiceId={invoiceId} number={number} onSaved={revised=>{setReconciled({scope:identity,revised});setRevision(value=>value+1);if(revised)onDraftRevised?.();}}/>}
    {reconciled?.scope===identity && <p role="status">{reconciled.revised?'Korrigierte Beträge gespeichert.':'Zahlungsnachweis geprüft.'} Bitte den aktuellen XML-Stand erneut prüfen.</p>}
    {error?<p role="alert" className="text-destructive">{error}</p>:null}
    <div className="flex flex-wrap gap-2"><Button type="button" disabled={loading||running||saving||!state?.ready} onClick={()=>void check()}>{running?'Externe Prüfung läuft …':'XML-Entwurf extern prüfen'}</Button><Button type="button" variant="outline" disabled={running||loading||saving} onClick={()=>setRevision(value=>value+1)}>Datengrundlage neu laden</Button></div>
    {running?<p role="status">Der Prüflauf kann bis zu einer Minute dauern.</p>:null}
    {result?<div role="status" className="min-w-0 space-y-3 rounded-md border p-3 [overflow-wrap:anywhere]">
      <p className="font-semibold">{result.accepted?'XML-Entwurf von KoSIT akzeptiert':'XML-Entwurf von KoSIT abgewiesen'}</p>
      <p>Grunddaten-Version {result.detailsVersion} · {new Date(result.validatedAt).toLocaleString('de-DE')} · {result.errors} Fehler · {result.warnings} Hinweise</p>
      <p className="text-muted-foreground">XRechnung {result.policy.xrechnungVersion} · Prüfregeln {result.policy.validatorConfigurationRelease}. Dies ist keine endgültige Belegfreigabe. Nach Änderungen bitte erneut prüfen.</p>
      {result.diagnostics.length?<ul className="space-y-2">{result.diagnostics.map((item,index)=><li key={`${item.code}:${index}`}><strong>{item.code}</strong>: {item.message}</li>)}</ul>:null}
      <details><summary className="min-h-11 cursor-pointer py-3">Prüfnachweis dieser Datenkopie</summary><p>XML-Hash: {result.documentSha256}</p><p>Bericht-Hash: {result.reportXmlSha256}</p></details>
    </div>:null}
    <InvoiceXmlArtifactPanel key={identity} invoiceId={invoiceId} number={number} source={state} revision={revision} busy={running||loading} onWorking={setSaving} onReleased={onReleased}/>
  </section>;
}

const readinessCopy = {
  SOURCE_BLOCKED: ['Rechnungsdaten prüfen', 'Klär die folgenden Punkte und speichere die korrigierten Rechnungsdaten.'],
  CHECKPOINT_MISSING: ['XML-Prüfkopie fehlt', 'Prüfe und speichere unten eine XML-Prüfkopie für den aktuellen Entwurf.'],
  CHECKPOINT_STALE: ['XML-Prüfkopie gehört zu einem früheren Stand', 'Speichere eine neue XML-Prüfkopie für die geänderten Rechnungsdaten.'],
  CHECKPOINT_UNVERIFIED: ['XML-Prüfkopie konnte nicht bestätigt werden', 'Prüfe und speichere eine neue Kopie. Der bisherige Stand bleibt im Verlauf erhalten.'],
  TECHNICAL_EVIDENCE_PRESENT: ['Technischer Nachweis bestätigt', 'Die fachliche Prüfung und die endgültige Rechnungsfreigabe stehen noch aus.'],
} as const;

function InvoiceXmlReleaseReadiness({invoiceId,number,disabled}:{invoiceId:string;number:string;disabled:boolean}) {
  const controller=useRef<AbortController|null>(null);
  const [result,setResult]=useState<XmlReleaseReadiness|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>()=>controller.current?.abort(),[]);

  const check=async()=>{
    if(disabled||controller.current)return;
    const request=new AbortController();
    controller.current=request;
    setLoading(true);
    setResult(null);
    setError(false);
    try{
      const next=await api.releaseReadiness(invoiceId,request.signal);
      if(next.invoiceNumber!==number)throw new Error('invoice mismatch');
      if(!request.signal.aborted)setResult(next);
    }catch{
      if(!request.signal.aborted)setError(true);
    }finally{
      controller.current=null;
      if(!request.signal.aborted)setLoading(false);
    }
  };

  return <section aria-label="Freigabevoraussetzungen" className="min-w-0 space-y-3 rounded-md border p-3">
    <h3 className="text-base font-semibold">Freigabevoraussetzungen</h3>
    <p className="leading-relaxed text-muted-foreground">Gleicht den aktuell gespeicherten Rechnungsentwurf mit seiner XML-Prüfkopie und den Prüfberichten ab.</p>
    <Button type="button" variant="outline" disabled={disabled||loading} onClick={()=>void check()}>
      {loading?'Voraussetzungen werden geprüft …':'Freigabevoraussetzungen prüfen'}
    </Button>
    {error?<p role="alert" className="text-destructive">Die Prüfung konnte nicht abgeschlossen werden. Bitte starte sie erneut.</p>:null}
    {result?<div role="status" className="space-y-2 [overflow-wrap:anywhere]">
      <p className="font-semibold">{readinessCopy[result.state][0]}</p>
      <p>{readinessCopy[result.state][1]}</p>
      {result.issues.length?<ul className="list-disc space-y-1 ps-5">{result.issues.map(issue=><li key={issue.code}>{issue.message}</li>)}</ul>:null}
      {result.evidence?<p>Prüfkopie {result.evidence.version} · Grunddaten {result.evidence.detailsVersion} · {result.evidence.warnings} {result.evidence.warnings===1?'Hinweis':'Hinweise'} aus dem Prüflauf</p>:null}
      {result.evidence?.warnings?<p>Sieh dir vor der fachlichen Freigabe die Hinweise aus dem externen Prüflauf an.</p>:null}
      <p className="text-muted-foreground">Stand der Abfrage {new Date(result.checkedAt).toLocaleString('de-DE')}</p>
    </div>:null}
  </section>;
}

function InvoiceReleasePanel({invoiceId,number,onReleased}:{invoiceId:string;number:string;onReleased?:()=>void}) {
  const [orientation,setOrientation]=useState<ReleaseOrientation>('portrait');
  const [view,setView]=useState<InvoiceReleaseState|null>(null);
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const controller=useRef<AbortController|null>(null);
  const pending=useRef<{hash:string;key:string}|null>(null);
  const onReleasedRef=useRef(onReleased);
  onReleasedRef.current=onReleased;

  const run=useCallback(async(task:'read'|'approve'|'pdf'|'xml',value?:InvoiceReleaseState)=>{
    if(controller.current)return;
    const request=new AbortController();
    controller.current=request;
    setBusy(true);
    setError('');
    if(task==='read'){setView(null);setConfirmed(false);}
    try{
      if(task==='pdf'||task==='xml'){
        if(value?.state!=='RELEASED')return;
        const blob=await api.downloadReleased(value,task,request.signal);
        if(request.signal.aborted)return;
        const url=URL.createObjectURL(blob);
        const anchor=document.createElement('a');
        anchor.href=url;
        anchor.download=`Rechnung-${number.replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,100)}.${task}`;
        anchor.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
        return;
      }
      let next:InvoiceReleaseState;
      if(task==='approve'){
        if(value?.state!=='READY')return;
        if(pending.current?.hash!==value.approvalHash)pending.current={hash:value.approvalHash,key:crypto.randomUUID()};
        next=await api.approve(invoiceId,value.approvalHash,value.orientation,pending.current.key,request.signal);
      }else{
        next=await api.release(invoiceId,orientation,request.signal);
      }
      if(request.signal.aborted)return;
      if(next.invoiceNumber!==number)throw new Error('invoice mismatch');
      setView(next);
      if(next.state==='RELEASED')onReleasedRef.current?.();
    }catch{
      if(request.signal.aborted)return;
      if(task==='approve'){
        setConfirmed(false);
        setView(null);
        setError('Freigabe nicht bestätigt. Lade den gespeicherten Stand, bevor du es erneut versuchst.');
      }else{
        setError(task==='read'?'Der Freigabestand konnte nicht geladen werden.':'Die freigegebene Datei konnte nicht sicher geladen werden.');
      }
    }finally{
      if(controller.current===request){controller.current=null;setBusy(false);}
    }
  },[invoiceId,number,orientation]);

  useEffect(()=>{
    void run('read');
    return()=>{const request=controller.current;controller.current=null;request?.abort();};
  },[run]);
  if(view?.state==='UNAVAILABLE')return null;
  const approved=view?.state==='RELEASED';
  return <section aria-label="Verbindliche Rechnungsfreigabe" data-autosave-ignore className="min-w-0 space-y-3 rounded-md border p-3">
    <h3 className="text-base font-semibold">{approved?'Freigegebene Rechnung':'Rechnung freigeben'}</h3>
    {approved?<div className="space-y-2">
      <p role="status">Freigegeben am {new Date(view.releasedAt).toLocaleString('de-DE')} · Prüfkopie {view.artifactVersion}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={()=>void run('pdf',view)}>Freigegebenes PDF herunterladen</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>void run('xml',view)}>Freigegebene XML herunterladen</Button>
      </div>
      <div className="space-y-2 border-t pt-3">
        <p className="text-sm text-muted-foreground">Für einen zweiten formalen Prüflauf die heruntergeladene XML-Datei im Serviceportal selbst auswählen.</p>
        <PublicInvoiceValidatorLink />
      </div>
    </div>:null}
    {view?.state==='READY'?<>
      <p className="break-words">{view.customer} · {formatReportMoney(view.amount)} · {view.taxTreatment==='REVERSE_CHARGE_13B'?'§ 13b':'Standardsteuer'}</p>
      <p>XML-Prüfkopie {view.artifactVersion} · {view.warnings} {view.warnings===1?'Hinweis':'Hinweise'} aus dem Prüflauf</p>
      <label className="block space-y-1">Ausrichtung der freigegebenen PDF-Datei
        <select className="block h-10 max-w-full rounded-md border bg-background px-2" value={orientation} disabled={busy} onChange={event=>{setConfirmed(false);setView(null);setOrientation(event.target.value==='landscape'?'landscape':'portrait');}}>
          <option value="portrait">A4 Hochformat</option><option value="landscape">A4 Querformat</option>
        </select>
      </label>
      <p className="text-muted-foreground">Die Freigabe schreibt Rechnung, PDF und XML fest. Der Versand erfolgt separat.</p>
      <label className="flex min-h-11 items-start gap-2 py-2"><input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" checked={confirmed} disabled={busy} onChange={event=>setConfirmed(event.target.checked)}/><span>Ich habe Belegdaten, Beträge und Prüfhinweise fachlich geprüft.</span></label>
      <Button type="button" disabled={!confirmed||busy} onClick={()=>void run('approve',view)}>Rechnung verbindlich freigeben</Button>
    </>:null}
    {view?.state==='BLOCKED'?<p>Für die Freigabe ist eine bestätigte XML-Prüfkopie zum aktuellen Entwurf erforderlich.</p>:null}
    {busy?<p role="status">Der Freigabestand wird verarbeitet …</p>:null}
    {error?<p role="alert" className="text-destructive">{error}</p>:null}
    {!approved&&view?.state!=='READY'&&!busy?<Button type="button" variant="outline" onClick={()=>void run('read')}>Freigabestand laden</Button>:null}
  </section>;
}

function InvoiceXmlArtifactPanel({invoiceId,number,source,revision,busy,onWorking,onReleased}:{invoiceId:string;number:string;source:XmlPreviewState|null;revision:number;busy:boolean;onWorking:(value:boolean)=>void;onReleased?:()=>void}){
  const [records,setRecords]=useState<XmlArtifact[]>([]),[loading,setLoading]=useState(true),[working,setWorking]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[confirmed,setConfirmed]=useState(false),[uncertain,setUncertain]=useState(false);
  const mounted=useRef(true),controller=useRef<AbortController|null>(null),pending=useRef<{key:string;fingerprint:string}|null>(null),locked=useRef(false);
  useEffect(()=>setConfirmed(false),[source?.fingerprint]);
  const load=useCallback(async(signal?:AbortSignal)=>{const list=await api.artifacts(invoiceId,signal);if(list.invoiceNumber!==number)throw new Error('invoice mismatch');if(mounted.current)setRecords(list.records);},[invoiceId,number]);
  useEffect(()=>{mounted.current=true;const abort=new AbortController();void load(abort.signal).catch(()=>{if(mounted.current)setError('Gespeicherte XML-Prüfkopien konnten nicht geladen werden.');}).finally(()=>{if(mounted.current)setLoading(false);});return()=>{mounted.current=false;abort.abort();controller.current?.abort();onWorking(false);};},[load,onWorking]);
  const run=async(action:'save'|'recover'|'download',saved?:XmlArtifact)=>{
    if(locked.current||busy)return;
    if(action==='save'&&(!confirmed||!source?.ready||!source.fingerprint))return;
    locked.current=true;setWorking(true);onWorking(true);setError('');setMessage('');const abort=new AbortController();controller.current=abort;
    try{
      if(action==='save'){
        if(pending.current&&pending.current.fingerprint!==source!.fingerprint)pending.current=null;
        pending.current??={key:crypto.randomUUID(),fingerprint:source!.fingerprint!};
        const next=await api.saveArtifact(invoiceId,pending.current.fingerprint,pending.current.key,abort.signal);
        if(!mounted.current)return;if(next.invoiceNumber!==number)throw new Error('invoice mismatch');
        pending.current=null;setUncertain(false);setConfirmed(false);setRecords(old=>[next,...old.filter(row=>row.id!==next.id)].slice(0,20));setMessage(`XML-Prüfkopie · Stand ${next.version} gespeichert. Der Beleg bleibt ein Entwurf.`);
      }else if(action==='recover'){
        const attempt=pending.current;
        if(attempt){
          const found=await api.artifacts(invoiceId,abort.signal,attempt.key);if(!mounted.current)return;
          if(found.invoiceNumber!==number)throw new Error('invoice mismatch');
          if(found.records.length){const next=found.records[0];if(next.sourceFingerprint!==attempt.fingerprint)throw new Error('invoice mismatch');pending.current=null;setUncertain(false);setConfirmed(false);setMessage(`Gespeicherten Stand ${next.version} gefunden.`);}
          else{setUncertain(false);setMessage('Noch kein gespeicherter Stand gefunden. Ein erneuter Versuch verwendet dieselbe Speichernummer.');}
        }
        await load(abort.signal);
      }else if(saved){
        const blob=await api.downloadArtifact(invoiceId,saved,abort.signal);if(!mounted.current)return;
        const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=`${number.replace(/[^A-Za-z0-9._-]/g,'_').slice(0,80)}-Pruefkopie-v${saved.version}.xml`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
    }catch{
      if(mounted.current){if(action==='save'){setUncertain(true);setError('Speichern nicht bestätigt. Bitte zuerst den Speicherstand prüfen.');}else setError(action==='download'?'Die gespeicherte XML-Prüfkopie konnte nicht sicher heruntergeladen werden.':'Der Speicherstand konnte nicht bestätigt werden.');}
    }finally{locked.current=false;if(mounted.current){setWorking(false);onWorking(false);}}
  };
  const evidenceScope=`${number}:${revision}:${source?.fingerprint??'none'}:${records[0]?.id??'none'}`;
  return <section aria-label="Gespeicherte XML-Prüfkopien" data-autosave-ignore className="min-w-0 space-y-3 border-t pt-4">
    <InvoiceReleasePanel key={`release:${evidenceScope}`} invoiceId={invoiceId} number={number} onReleased={onReleased}/>
    <InvoiceXmlReleaseReadiness key={`readiness:${evidenceScope}`} invoiceId={invoiceId} number={number} disabled={loading||busy||working}/>
    <h3 className="text-base font-semibold">XML-Prüfkopien speichern</h3>
    <p className="leading-relaxed text-muted-foreground">Ein eigener Prüflauf speichert die akzeptierte XML-Datei mit Prüfberichten und Zeitstempel. Der gespeicherte Stand bleibt erhalten. Das ist eine Prüfkopie des Entwurfs; endgültige Rechnungsfreigabe und Versand folgen gesondert.</p>
    <label className="flex min-h-11 items-start gap-2 py-2"><input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" checked={confirmed} disabled={loading||working||busy||uncertain||!source?.ready} onChange={event=>setConfirmed(event.target.checked)}/><span>Diesen Rechnungsstand prüfen und als XML-Prüfkopie speichern.</span></label>
    <div className="flex flex-wrap gap-2"><Button type="button" disabled={!confirmed||!source?.ready||loading||working||busy||uncertain} onClick={()=>void run('save')}>{working?'Bitte warten …':'Prüfen und Prüfkopie speichern'}</Button><Button type="button" variant="outline" disabled={loading||working||busy} onClick={()=>void run('recover')}>Speicherstand prüfen</Button></div>
    {loading?<p role="status">Gespeicherte Prüfkopien werden geladen …</p>:null}
    {error?<p role="alert" className="text-destructive">{error}</p>:null}{message?<p role="status">{message}</p>:null}
    {!loading&&!records.length?<p className="text-muted-foreground">Noch keine XML-Prüfkopie gespeichert.</p>:null}
    {records.length?<ul className="space-y-2" aria-label="Letzte 20 XML-Prüfkopien">{records.map(row=><li key={row.id} className="min-w-0 space-y-2 rounded-md border p-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">Prüfkopie · Stand {row.version}</p><p className="text-muted-foreground">{new Date(row.createdAt).toLocaleString('de-DE')} · Grunddaten {row.detailsVersion}</p></div><Button type="button" variant="outline" disabled={working||busy} onClick={()=>void run('download',row)} aria-label={`XML-Prüfkopie Stand ${row.version} herunterladen`}>Prüfkopie herunterladen</Button></div>
      <p>{row.current&&source?.fingerprint===row.sourceFingerprint?'Passt zum geladenen Entwurf.':'Gespeicherter früherer Stand. Vor weiterer Nutzung den aktuellen Entwurf prüfen.'}</p>
      <details><summary className="min-h-11 cursor-pointer py-3">Prüfnachweis für Stand {row.version}</summary><p>Von KoSIT akzeptiert · {row.validation.warnings} Hinweise</p><p>XML-Hash: {row.validation.documentSha256}</p><p>Nachweis-Hash: {row.manifestHash}</p></details>
    </li>)}</ul>:null}
    {records.some(row=>row.current&&source?.fingerprint===row.sourceFingerprint)&&
      <div className="space-y-2">
        <p className="text-muted-foreground">Für einen zweiten formalen Prüflauf die aktuelle XML-Prüfkopie herunterladen und im Serviceportal selbst auswählen.</p>
        <PublicInvoiceValidatorLink />
      </div>}
  </section>;
}
