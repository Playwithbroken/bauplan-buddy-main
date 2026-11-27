import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {DOCUMENT_PRESENCE_OVERVIEW_BATCH,type DocumentPresenceOverviewData} from '@/services/api/documentPresenceOverview';
import {useAuth} from '@/contexts/AuthContext';
export type DocumentPresenceMode='viewing'|'editing';
export type DocumentPresenceData<F extends string=string>={serverTime:string;lease:{sessionId:string;sequence:number;mode:DocumentPresenceMode;expiresAt:string;activeField?:F|null};peers:Array<{userId:string;name:string;mode:DocumentPresenceMode;expiresAt:string;activeFields?:Array<{field:F;expiresAt:string}>}>;truncated:boolean};
type PresenceApi<F extends string,D extends DocumentPresenceData<F>>={captureIdentity:()=>()=>boolean;join:(id:string,session:string,mode:DocumentPresenceMode,signal?:AbortSignal,field?:F|null)=>Promise<D>;heartbeat:(id:string,session:string,sequence:number,mode:DocumentPresenceMode,signal?:AbortSignal,field?:F|null)=>Promise<D>;leave:(id:string,session:string,identity:()=>boolean)=>Promise<void>};
export type DocumentPresenceConfig<F extends string,D extends DocumentPresenceData<F>>={key:string;api:PresenceApi<F,D>;needsNewSession:(error:unknown)=>boolean;numberOf:(data:D)=>string;labels:Partial<Record<F,string>>;resolveLabel?:(field:string)=>string|undefined;roles:string[];regionLabel:string;editingLabel:string;copy?:{title:string;viewingLabel:string;empty:string}};
const colors=[{border:'border-sky-500/60',ring:'ring-sky-500/60'},{border:'border-violet-500/60',ring:'ring-violet-500/60'},{border:'border-teal-500/60',ring:'ring-teal-500/60'},{border:'border-amber-500/60',ring:'ring-amber-500/60'},{border:'border-rose-500/60',ring:'ring-rose-500/60'}];
function color(id:string){let hash=0;for(const char of id)hash=(hash*31+char.charCodeAt(0))>>>0;return colors[hash%colors.length];}
type Peer=DocumentPresenceData['peers'][number];
const FieldPresenceContext=createContext<{peers:Peer[];kind:string;labels:Partial<Record<string,string>>;focus:(field:string|null)=>void}|null>(null);
const nearestPresenceArea = (target: EventTarget | null) =>
  target instanceof Element ? target.closest('[data-document-presence-field]') : null;
export function DocumentPresenceField({field,children,className='',label: ownLabel}:{field:string;children:ReactNode;className?:string;label?:string}){
  const context=useContext(FieldPresenceContext),peers=context?.peers.filter(peer=>peer.activeFields?.some(active=>active.field===field))??[];
  const names=peers.map(peer=>peer.name).join(', '),label=ownLabel??context?.labels[field]??field;
  return <div role="group" aria-label={names?`${label} · ${names} ${peers.length===1?'arbeitet':'arbeiten'} hier`:label} data-document-presence-field={field} data-invoice-presence-field={context?.kind==='invoice'?field:undefined} data-presence-active={peers.length?'true':undefined}
    className={`relative min-w-0 rounded-md ${className} ${peers.length?`ring-2 ring-offset-4 ring-offset-background ${color(peers[0].userId).ring}`:''}`}
    onFocusCapture={event => {
      if (nearestPresenceArea(event.target) === event.currentTarget
        && event.target instanceof Element
        && event.target.closest('input:not([type="hidden"]),textarea,select,[role="combobox"],[contenteditable="true"]')) context?.focus(field);
    }}
    onBlurCapture={event => {
      if (nearestPresenceArea(event.target) === event.currentTarget
        && nearestPresenceArea(event.relatedTarget) !== event.currentTarget) context?.focus(null);
    }}>
    {peers.length?<span data-autosave-ignore aria-hidden="true" title={names} className="pointer-events-none absolute -top-3 right-2 z-10 max-w-[calc(100%-1rem)] truncate rounded bg-background px-1.5 text-xs font-medium">{names}</span>:null}
    {children}
  </div>;
}
export function DocumentPresence<F extends string,D extends DocumentPresenceData<F>>({objectId,number,mode='viewing',children,config,active=true}:{objectId:string;number:string;mode?:DocumentPresenceMode;children?:ReactNode;config:DocumentPresenceConfig<F,D>;active?:boolean}){
  const {user,hasRole,accessToken}=useAuth(),allowed=active&&hasRole(config.roles),enabled=allowed&&Boolean(accessToken&&user?.id&&user.organizationId);
  const identity=`${config.key}:${user?.organizationId}:${user?.id}:${user?.role}:${enabled}:${objectId}:${number}`;
  const [focused,setFocused]=useState<{identity:string;field:F}|null>(null);
  const activeField=enabled&&mode==='editing'&&focused?.identity===identity?focused.field:null;
  const focus = useCallback((field: string | null) => {
    const recognized = field && (Object.prototype.hasOwnProperty.call(config.labels, field) || config.resolveLabel?.(field));
    setFocused(recognized && enabled && mode === 'editing' ? { identity, field: field as F } : null);
  }, [enabled, mode, identity, config]);
  const desired=useRef({mode,activeField});desired.current={mode,activeField};const trigger=useRef<()=>void>(()=>undefined);
  const [state,setState]=useState<{identity:string;data:D;receivedAt:number}|null>(null),[clock,setClock]=useState(()=>performance.now());
  useEffect(()=>{
    const api=config.api;
    setState(null);if(!enabled)return;
    let disposed=false,cycle=0,joined=false,busy=false,sequence=0,sessionId=crypto.randomUUID(),controller:AbortController|null=null;
    const originalIdentity=api.captureIdentity();
    const release=(id:string)=>{void api.leave(objectId,id,originalIdentity).catch(()=>undefined);};
    const sync=async()=>{
      if(disposed||document.hidden||busy)return;busy=true;const turn=cycle,sent=desired.current,id=sessionId,abort=new AbortController();controller=abort;
      try{
        const next=joined?await api.heartbeat(objectId,id,++sequence,sent.mode,abort.signal,sent.activeField):await api.join(objectId,id,sent.mode,abort.signal,sent.activeField);
        if(disposed||cycle!==turn)return;if(config.numberOf(next)!==number)throw new Error('document presence mismatch');
        joined=true;sequence=Math.max(sequence,next.lease.sequence);setState({identity,data:next,receivedAt:performance.now()});
      }catch(error){
        if(disposed||cycle!==turn)return;setState(null);
        if(config.needsNewSession(error)){release(sessionId);sessionId=crypto.randomUUID();joined=false;sequence=0;}
      }finally{
        if(cycle===turn){busy=false;controller=null;if(!disposed&&(desired.current.mode!==sent.mode||desired.current.activeField!==sent.activeField))void sync();}
      }
    };
    const suspend=()=>{cycle++;controller?.abort();controller=null;busy=false;release(sessionId);joined=false;sequence=0;desired.current={mode:desired.current.mode,activeField:null};setFocused(null);setState(null);};
    const visibility=()=>{if(document.hidden)suspend();else{sessionId=crypto.randomUUID();void sync();}};
    const pagehide=()=>suspend();trigger.current=()=>void sync();void sync();
    const heartbeat=setInterval(()=>void sync(),5000),tick=setInterval(()=>setClock(performance.now()),1000);
    document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide);
    return()=>{disposed=true;cycle++;controller?.abort();release(sessionId);clearInterval(heartbeat);clearInterval(tick);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pagehide);trigger.current=()=>undefined;};
  },[enabled,identity,objectId,number,config]);
  useEffect(()=>{trigger.current();},[mode,activeField]);
  useEffect(()=>{if(mode!=='editing')setFocused(null);},[mode]);
  const current=state?.identity===identity?state:null,age=current?Math.max(0,Math.max(clock,performance.now())-current.receivedAt):Infinity;
  const confirmed=enabled&&Boolean(current&&age<10000&&Date.parse(current.data.lease.expiresAt)-Date.parse(current.data.serverTime)>age);
  const peers=confirmed?current!.data.peers.filter(peer=>peer.userId!==user?.id&&Date.parse(peer.expiresAt)-Date.parse(current!.data.serverTime)>age).map(peer=>({...peer,activeFields:peer.activeFields?.filter(active=>Date.parse(active.expiresAt)-Date.parse(current!.data.serverTime)>age)})):[];
  return <FieldPresenceContext.Provider value={{peers,kind:config.key,labels:config.labels,focus}}>{allowed?<section aria-label={config.regionLabel} data-autosave-ignore className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-3 text-sm">
    <p className="font-medium">{config.copy?.title??'Gemeinsam am Beleg'}</p>
    <div role="status" aria-live="polite" className="min-w-0 space-y-2">
      {!enabled?<p className="text-muted-foreground">Die Mitarbeiteranzeige ist bei verbundener Firmenanmeldung verfügbar.</p>:!confirmed?<p className="text-muted-foreground">Anwesenheit derzeit nicht bestätigt. Die Verbindung wird erneut geprüft.</p>:peers.length?<ul className="flex min-w-0 flex-wrap gap-2">{peers.map(peer=><li key={peer.userId} className={`min-w-0 max-w-full rounded-md border-l-4 bg-background px-3 py-2 [overflow-wrap:anywhere] ${color(peer.userId).border}`}><span className="font-medium">{peer.name}</span><span> · {peer.mode==='editing'?config.editingLabel:config.copy?.viewingLabel??'sieht den Beleg an'}{peer.activeFields?.length?` · ${[...new Set(peer.activeFields.map(active=>config.labels[active.field]??config.resolveLabel?.(active.field)).filter(Boolean))].join(', ')}`:''}</span></li>)}</ul>:current!.data.truncated?<p>Die Anzeige weiterer Mitarbeiter wird aktualisiert.</p>:<p className="text-muted-foreground">{config.copy?.empty??'Derzeit ist kein weiterer Mitarbeiter an diesem Beleg bestätigt.'}</p>}
      {confirmed&&peers.length>0&&current!.data.truncated?<p>Weitere Mitarbeiter sind anwesend.</p>:null}
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">Die Anzeige ist ein Hinweis, keine Bearbeitungssperre. Änderungen werden beim Speichern geprüft.</p>
  </section>:null}{children}</FieldPresenceContext.Provider>;
}

const emptyEditors = new Map<string, readonly string[]>();
type OverviewSnapshot = { scope: string; names: ReadonlyMap<string, readonly string[]> };

export function DocumentOverviewPresence({ documentIds, active, roles, fetchOverview, children }: {
  documentIds: readonly string[];
  roles: string[];
  fetchOverview: (ids: readonly string[], signal: AbortSignal) => Promise<DocumentPresenceOverviewData>;
  active: boolean;
  children: (editors: ReadonlyMap<string, readonly string[]>) => ReactNode;
}) {
  const { user, hasRole, accessToken } = useAuth();
  const enabled = active && Boolean(accessToken && user?.id && user.organizationId) && hasRole(roles);
  // Sorting keeps the polling session stable when the user changes the sort order.
  const documentKey = enabled && documentIds.length ? JSON.stringify([...new Set(documentIds)].sort()) : '';
  const scope = JSON.stringify([user?.organizationId, user?.id, user?.role, documentKey]);
  const [snapshot, setSnapshot] = useState<OverviewSnapshot | null>(null);

  useEffect(() => {
    setSnapshot(null);
    if (!documentKey) return;
    const ids: string[] = JSON.parse(documentKey);
    const batches: string[][] = [];
    for (let offset = 0; offset < ids.length; offset += DOCUMENT_PRESENCE_OVERVIEW_BATCH) {
      batches.push(ids.slice(offset, offset + DOCUMENT_PRESENCE_OVERVIEW_BATCH));
    }

    let pending: AbortController | undefined;
    let expires: ReturnType<typeof setTimeout> | undefined;
    const clear = () => {
      pending?.abort();
      pending = undefined;
      clearTimeout(expires);
    };
    const suspend = () => {
      clear();
      setSnapshot(null);
    };
    const refresh = async () => {
      if (pending || document.hidden || !navigator.onLine) return;
      const request = new AbortController();
      pending = request;
      const startedAt = performance.now();
      try {
        const results = await Promise.all(batches.map(batch => fetchOverview(batch, request.signal)));
        if (request.signal.aborted) return;
        const activity = results.flatMap(result => result.documents.map(document => ({
          id: document.id,
          editors: document.editors.map(editor => ({
            name: editor.name,
            until: startedAt + Math.min(10000, Date.parse(editor.expiresAt) - Date.parse(result.serverTime)),
          })),
        })));
        const publish = () => {
          clearTimeout(expires);
          const now = performance.now();
          let nextExpiry = Infinity;
          const names = new Map<string, string[]>();
          for (const { id, editors } of activity) {
            const current = editors.filter(editor => editor.until > now);
            if (!current.length) continue;
            names.set(id, current.map(editor => editor.name));
            nextExpiry = Math.min(nextExpiry, ...current.map(editor => editor.until));
          }
          setSnapshot(names.size ? { scope, names } : null);
          if (nextExpiry < Infinity) expires = setTimeout(publish, Math.ceil(nextExpiry - now));
        };
        publish();
      } catch {
        if (!request.signal.aborted) suspend();
      } finally {
        if (pending === request) pending = undefined;
      }
    };
    const visibility = () => { if (document.hidden) suspend(); else void refresh(); };
    const poll = setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', suspend);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('offline', suspend);
    window.addEventListener('online', refresh);
    void refresh();
    return () => {
      clear();
      clearInterval(poll);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('offline', suspend);
      window.removeEventListener('online', refresh);
    };
  }, [documentKey, scope, fetchOverview]);

  return children(documentKey && snapshot?.scope === scope ? snapshot.names : emptyEditors);
}

