import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { documentKinds, parseDocumentTemplate, type DocumentKind } from '@/domain/documentTemplates';
import { documentTemplatesApi, type TemplateProfile } from '@/services/api/documentTemplates.api';
import { procurementApi, type BusinessPartnerOption } from '@/services/api/procurement.api';
import { getEnvVar } from '@/utils/env';
import { ApiError } from '@/services/apiClient';
import DocumentTemplateFields from './DocumentTemplateFields';
const labels: Record<DocumentKind, string> = { quote: 'Angebot', orderConfirmation: 'Auftragsbestätigung', invoice: 'Rechnung', deliveryNote: 'Lieferschein' };
export default function DocumentTemplateSettings() {
  const { user, hasRole } = useAuth(); const editable = hasRole(['ADMIN', 'MANAGER']); const apiEnabled = getEnvVar('VITE_USE_API', 'false') === 'true';
  const [importing, setImporting] = useState(false);
  const [customerError, setCustomerError] = useState('');
  const [needsReload, setNeedsReload] = useState(false); const [savedTemplate, setSavedTemplate] = useState(''); const errorRef = useRef<HTMLParagraphElement>(null);
  const [kind, setKind] = useState<DocumentKind>('quote'); const [customerId, setCustomerId] = useState(''); const [customers, setCustomers] = useState<BusinessPartnerOption[]>([]);
  const [profile, setProfile] = useState<TemplateProfile | null>(null); const [loadedFor, setLoadedFor] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [reload, setReload] = useState(0);
  const identity = `${user?.organizationId}:${user?.id}:${user?.role}:${kind}:${customerId}`;
  const current = useRef({ identity, active: true, writing: false });
  if (current.current.identity !== identity) current.current = { identity, active: true, writing: false };
  useEffect(() => { const scope = current.current; scope.active = true; return () => { scope.active = false; }; }, [identity]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  useEffect(() => { setCustomerId(''); }, [user?.organizationId, user?.id, user?.role, apiEnabled, editable]);
  useEffect(() => {
    setCustomers([]); setCustomerError(''); let active = true;
    if (apiEnabled && editable) void procurementApi.getBusinessPartnerOptions('CUSTOMER').then(rows => {
      if (!Array.isArray(rows) || rows.some(row => !row || typeof row.id !== 'string' || typeof row.number !== 'string' || typeof row.legalName !== 'string')) throw new Error('customer_options_invalid');
      if (active) setCustomers(rows);
    }).catch(() => { if (active) setCustomerError('Die Kundenauswahl konnte nicht geladen werden. Der Firmenstandard ist verfügbar. Bitte erneut laden, um eine Kundenvorlage zu wählen.'); });
    return () => { active = false; };
  }, [user?.organizationId, user?.id, user?.role, apiEnabled, editable, reload]);
  useEffect(() => {
    let active = true; setProfile(null); setLoadedFor(''); setSavedTemplate(''); setError(''); setNotice(''); setBusy(false); setImporting(false); setNeedsReload(false);
    if (apiEnabled && editable) void documentTemplatesApi.get(kind, customerId || undefined).then(next => { if (active) { setProfile(next); setLoadedFor(identity); setSavedTemplate(JSON.stringify(next.template)); } }).catch(() => { if (active) setError('Die Vorlage konnte nicht geladen werden. Bitte die Verbindung prüfen und erneut laden.'); });
    return () => { active = false; };
  }, [identity, kind, customerId, editable, apiEnabled, reload]);
  const save = async () => {
    if (!profile || loadedFor !== identity || !parseDocumentTemplate(profile.template) || busy || importing || needsReload || current.current.writing) return;
    const startedFor = current.current; startedFor.writing = true; setBusy(true); setError(''); setNotice('');
    try { const next = await documentTemplatesApi.save(kind, profile.template, profile.version, customerId || undefined); if (current.current === startedFor && startedFor.active) { setProfile(next); setSavedTemplate(JSON.stringify(next.template)); setNotice('Zentral gespeichert. Neue Belege übernehmen diese Vorlage; vorhandene Belegstände bleiben unverändert.'); } }
    catch { if (current.current === startedFor && startedFor.active) { setNeedsReload(true); setError('Die Speicherung wurde nicht bestätigt. Bitte den gespeicherten Stand neu laden und prüfen. Ihre Eingaben bleiben bis dahin erhalten.'); } }
    finally { startedFor.writing = false; if (current.current === startedFor && startedFor.active) setBusy(false); }
  };
  const saveStationeryForAll = async () => {
    if (!profile?.template.letterhead || !user?.organizationId || customerId || loadedFor !== identity || busy || importing || needsReload || current.current.writing || !parseDocumentTemplate(profile.template)) return;
    const startedFor = current.current; const stationery = profile.template;
    startedFor.writing = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await documentTemplatesApi.saveCompanyStationery({ letterhead: stationery.letterhead!, layout: stationery.layout }, { organizationId: user.organizationId, kind, expectedVersion: profile.version });
      if (current.current === startedFor && startedFor.active) {
        const updated = result.profiles[kind];
        setSavedTemplate(JSON.stringify(updated.template));
        setProfile({ ...updated, template: { ...updated.template, beforeText: stationery.beforeText, afterText: stationery.afterText } });
        setNotice('Briefpapier für alle vier Belegarten gemeinsam gespeichert. Individuelle Belegtexte bleiben erhalten.');
      }
    } catch (cause) { if (current.current === startedFor && startedFor.active) {
      setNeedsReload(true);
      setError(cause instanceof ApiError && cause.statusCode === 409 && cause.code !== 'document_template_session_changed'
        ? 'Keine Vorlage übernommen: Der gespeicherte Stand wurde inzwischen geändert oder muss geprüft werden. Bitte neu laden.'
        : 'Die gemeinsame Speicherung wurde nicht bestätigt. Bitte den gespeicherten Stand neu laden und prüfen, bevor Sie erneut übernehmen.');
    } }
    finally { startedFor.writing = false; if (current.current === startedFor && startedFor.active) setBusy(false); }
  };
  const dirty = Boolean(profile && loadedFor === identity && JSON.stringify(profile.template) !== savedTemplate);
  const changeSelection = (change: () => void) => { if ((!busy && !importing && !current.current.writing) && (!dirty || window.confirm('Nicht gespeicherte Änderungen werden beim Laden einer anderen Vorlage ersetzt. Möchten Sie fortfahren?'))) change(); };
  return <Card><CardHeader><CardTitle>Belegtexte und Briefpapier</CardTitle><p className="text-sm text-muted-foreground">Firmenstandard → Kundenvorlage → Anpassung beim Erstellen des einzelnen Belegs. Für Web und Desktop zentral gespeichert.</p></CardHeader><CardContent className="space-y-4">
    {!apiEnabled ? <p role="status">Zentrale Belegvorlagen benötigen die API-Verbindung. Lokale Druckeinstellungen bleiben separat verfügbar.</p> : !editable ? <p role="status">Vorlagen können nur von Administratoren und Projektleitung geändert werden.</p> : <>
      <fieldset disabled={busy || importing} className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Belegart<select aria-label="Belegart der Vorlage" className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={kind} onChange={event => changeSelection(() => setKind(event.target.value as DocumentKind))}>{documentKinds.map(entry => <option key={entry} value={entry}>{labels[entry]}</option>)}</select></label><label className="text-sm">Geltungsbereich<select aria-label="Geltungsbereich der Vorlage" className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={customerId} onChange={event => changeSelection(() => setCustomerId(event.target.value))}><option value="">Firmenstandard (alle Kunden)</option>{customers.map(entry => <option key={entry.id} value={entry.id}>{entry.number} · {entry.displayName || entry.legalName}</option>)}</select></label></fieldset>
      {customerError ? <p role="status" className="text-sm text-muted-foreground">{customerError}</p> : null}
      {loadedFor === identity && profile ? <><p className="text-xs text-muted-foreground">{profile.inherited ? 'Noch keine eigene Vorlage: aktuell wird der Firmen- bzw. Systemstandard verwendet.' : `Gespeicherte Vorlage, Version ${profile.version}.`}</p><DocumentTemplateFields value={profile.template} disabled={busy} scopeKey={identity} onBusyChange={setImporting} onChange={template => { setProfile({ ...profile, template }); setNotice(''); }} /><p className="text-sm text-muted-foreground">Digitaler Druck und E-Mail enthalten Firmenkopf und Fuß. Beim Druck auf vorgedrucktes Briefpapier bleiben diese Bereiche frei. Hoch- und Querformat verwenden dieselben Millimeterwerte.</p></> : !error ? <p role="status">Vorlage wird geladen…</p> : null}
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center [&>button]:h-auto [&>button]:min-h-11 [&>button]:whitespace-normal [&>button]:py-3">
        {loadedFor === identity && profile ? <Button disabled={busy || importing || needsReload || !parseDocumentTemplate(profile.template)} onClick={() => void save()}>{busy ? 'Wird gespeichert…' : 'Vorlage zentral speichern'}</Button> : null}
        {loadedFor === identity && profile?.template.letterhead && !customerId ? <Button variant="outline" disabled={busy || importing || needsReload || !parseDocumentTemplate(profile.template)} onClick={() => void saveStationeryForAll()}>Briefpapier für alle Belegarten speichern</Button> : null}
        <Button variant="outline" disabled={busy || importing} onClick={() => changeSelection(() => setReload(value => value + 1))}>Gespeicherte Vorlage neu laden</Button>
      </div>
    </>}{error ? <p role="alert" ref={errorRef} tabIndex={-1} className="text-destructive">{error}</p> : null}{notice ? <p role="status">{notice}</p> : null}
  </CardContent></Card>;
}
