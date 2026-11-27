import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Search, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeaderCard } from '@/components/ui/page-patterns';
import { ServerProcurementView } from '@/components/operations/OperationsBoard';
import ServerMasterDataDialog, { type MasterDataCreation } from '@/components/operations/ServerMasterDataDialog';
import { selectBillingAddress } from '@/domain/businessPartnerAddress';
import { procurementApi, type BusinessPartnerOption, type ProcurementMasterData, type ProcurementOverviewRecord } from '@/services/api/procurement.api';
import type { PrintSettings } from '@/components/settings/printSettingsTypes';
import type { DocumentInboxFilters } from '@/components/operations/DocumentInboxPanel';

type Props = { view: 'customers' | 'documents'; printSettings: PrintSettings };

/** API routes only. Never merge account-independent local demo/recovery data. */
export default function CentralCompanyData(props: Props) {
  const { user, isLoading, isAuthenticated } = useAuth();
  if (isLoading) return <p role="status">Firmenkonto wird geladen…</p>;
  if (!isAuthenticated || !user?.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER', 'USER'].includes(user.role)) {
    return <div className="space-y-3 p-5"><h1 className="text-2xl font-semibold">{props.view === 'customers' ? 'Kunden' : 'Dokumente'}</h1><p>Für diesen Bereich fehlt ein aktives Firmenkonto mit Leseberechtigung.</p></div>;
  }
  return props.view === 'customers'
    ? <CustomerWorkspace key={`${user.organizationId}:${user.id}:${user.role}`} admin={user.role === 'ADMIN'} />
    : <DocumentWorkspace key={`${user.organizationId}:${user.id}:${user.role}`} role={user.role === 'ADMIN' ? 'Admin' : user.role === 'MANAGER' ? 'Projektleitung' : 'Team'} printSettings={props.printSettings} />;
}

function CustomerWorkspace({ admin }: { admin: boolean }) {
  const [customers, setCustomers] = useState<BusinessPartnerOption[] | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [editor, setEditor] = useState<{ data: ProcurementMasterData; writable: boolean } | null>(null);
  const alive = useRef(true);
  const saving = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true); setCustomers(null); setError(null);
    void procurementApi.getBusinessPartnerOptions('CUSTOMER', { retries: 0, signal: controller.signal }).then(data => {
      if (active) { setCustomers(data); setNeedsReview(false); }
    }).catch(() => { if (active) setError('Kunden konnten nicht geladen werden. Es werden keine lokalen Ersatzdaten angezeigt.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [revision]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('de-DE');
    return (customers ?? []).filter(customer => [customer.number, customer.legalName, customer.displayName, customer.email, customer.phone,
      ...customer.contacts.flatMap(contact => [contact.firstName, contact.lastName, contact.email]),
      ...customer.addresses.flatMap(address => [address.street, address.postalCode, address.city])].filter(Boolean).join(' ').toLocaleLowerCase('de-DE').includes(needle));
  }, [customers, query]);
  const openEditor = async () => {
    if (!admin || busy || needsReview || loading) return;
    setBusy(true); setError(null);
    try {
      const [data, status] = await Promise.all([procurementApi.getMasterData({ retries: 0 }), procurementApi.getMigrationRolloutStatus({ retries: 0 })]);
      if (alive.current) setEditor({ data, writable: status.active && Boolean(status.writeAccess?.active) });
    } catch { if (alive.current) setError('Kundenverwaltung konnte nicht sicher geladen werden. Es wurde nichts verändert.'); }
    finally { if (alive.current) setBusy(false); }
  };
  const save = async (creation: MasterDataCreation) => {
    if (!alive.current || !admin || !editor?.writable || saving.current || needsReview) throw new Error('customer_write_unavailable');
    if (creation.kind !== 'partner' && creation.kind !== 'partner-update') throw new Error('customer_action_only');
    if (!creation.input.roles.includes('CUSTOMER')) throw new Error('customer_role_required');
    saving.current = true; setBusy(true); setError(null);
    try {
      if (creation.kind === 'partner') await procurementApi.createBusinessPartner(creation.input);
      else await procurementApi.updateBusinessPartner(creation.id, creation.input);
    } catch (cause) {
      if (alive.current) { setNeedsReview(true); setError('Speicherung nicht bestätigt. Dialog schließen, Kunden neu laden und die Partnernummer prüfen. Nicht ungeprüft erneut anlegen.'); }
      throw cause;
    } finally { saving.current = false; if (alive.current) setBusy(false); }
    if (!alive.current) return;
    setEditor(null); setRevision(value => value + 1);
  };
  return <main className="mx-auto w-full min-w-0 max-w-7xl space-y-5 py-2">
    <PageHeaderCard title="Kunden" description="Ein gemeinsamer Kundenstamm für Angebote, Projekte, Rechnungen und Lieferscheine."
      actions={<><Button variant="outline" disabled={loading || busy || Boolean(editor)} onClick={() => setRevision(value => value + 1)}><RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />Aktualisieren</Button>
        {admin && <Button disabled={loading || busy || needsReview || Boolean(editor)} onClick={() => void openEditor()}><Users className="h-4 w-4" />Kunden verwalten</Button>}</>} />
    <p className="text-sm leading-relaxed text-muted-foreground">Zentrale Firmendaten · hier werden aktive Kunden angezeigt. {admin ? 'Weitere Kundenstände sind in der Kundenverwaltung sichtbar.' : 'Die Stammdatenpflege ist der Administration vorbehalten.'} Lokale Altdaten werden nicht automatisch übernommen.</p>
    {error && <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{error}</p>}
    <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
      <label className="flex min-w-0 flex-1 basis-72 items-center gap-2"><Search className="h-4 w-4 shrink-0 text-muted-foreground" /><Input aria-label="Zentrale Kunden suchen" placeholder="Name, Nummer, Ansprechpartner oder Ort" value={query} onChange={event => setQuery(event.target.value)} /></label>
      {query && <Button variant="ghost" onClick={() => setQuery('')}>Suche leeren</Button>}
      {customers && <p role="status" className="text-sm text-muted-foreground">{filtered.length} von {customers.length} aktiven Kunden</p>}
    </div>
    {loading ? <p role="status" className="rounded-lg border p-5 text-sm">Zentrale Kunden werden geladen…</p> : customers && (filtered.length ?
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">{filtered.map(customer => <CustomerCard key={customer.id} customer={customer} />)}</div>
      : <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">{customers.length ? 'Keine Kunden passen zur Suche.' : 'Noch keine aktiven zentralen Kunden vorhanden.'}</p>)}
    {editor && <ServerMasterDataDialog customersOnly data={editor.data} readOnly={!editor.writable} onClose={() => { if (!saving.current) setEditor(null); }} onSave={save} />}
  </main>;
}

function CustomerCard({ customer }: { customer: BusinessPartnerOption }) {
  const billing = selectBillingAddress(customer);
  const deliveries = customer.addresses.filter(address => address.type === 'DELIVERY');
  const contact = customer.contacts.find(person => person.isPrimary) ?? customer.contacts[0];
  return <article aria-label={`Kunde ${customer.number}`} className="min-w-0 space-y-4 rounded-xl border bg-card p-5 [overflow-wrap:anywhere]">
    <header><p className="text-xs font-medium text-muted-foreground">{customer.number}</p><h2 className="mt-1 text-lg font-semibold">{customer.displayName || customer.legalName}</h2>{customer.displayName && customer.displayName !== customer.legalName && <p className="text-sm text-muted-foreground">{customer.legalName}</p>}</header>
    <div className="grid gap-4 sm:grid-cols-2"><Address title="Rechnungsadresse" name={customer.legalName} address={billing} />
      <div className="space-y-3"><h3 className="text-xs font-semibold text-muted-foreground">Kontakt</h3>{contact && <p className="text-sm">{[contact.firstName, contact.lastName].filter(Boolean).join(' ')}</p>}
        <p className="text-sm">{customer.email || contact?.email || 'Keine E-Mail hinterlegt'}</p><p className="text-sm">{customer.phone || contact?.phone || 'Kein Telefon hinterlegt'}</p></div></div>
    {deliveries.length > 0 && <details className="rounded-lg border p-3"><summary className="min-h-6 cursor-pointer text-sm font-medium">Lieferadressen ({deliveries.length})</summary><div className="mt-3 grid gap-4 sm:grid-cols-2">{deliveries.map((address, index) => <Address key={index} title={`Lieferadresse ${index + 1}`} name={customer.legalName} address={address} />)}</div></details>}
    {(customer.paymentTermsText || customer.paymentTermsDays !== null) && <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">Zahlungsbedingungen: {customer.paymentTermsText || `${customer.paymentTermsDays} Tage`}</p>}
  </article>;
}

function Address({ title, name, address }: { title: string; name: string; address?: BusinessPartnerOption['addresses'][number] }) {
  return <div className="space-y-2"><h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>{address ? <address className="text-sm not-italic leading-relaxed"><div>{name}</div><div>{address.street}</div>{address.additionalLine && <div>{address.additionalLine}</div>}<div>{address.postalCode} {address.city}</div>{address.countryCode !== 'DE' && <div>{address.countryCode}</div>}</address> : <p className="text-sm text-muted-foreground">Keine Rechnungsadresse hinterlegt</p>}</div>;
}

function DocumentWorkspace({ role, printSettings }: { role: 'Admin' | 'Projektleitung' | 'Team'; printSettings: PrintSettings }) {
  const [filters, setFilters] = useState<DocumentInboxFilters>({ query: '', status: 'all', kind: 'all' });
  const [interactionBusy, setInteractionBusy] = useState(false);
  const [data, setData] = useState<{ overview: ProcurementOverviewRecord; writable: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true; const controller = new AbortController();
    setData(null); setLoading(true); setFailed(false);
    void Promise.all([procurementApi.getOverview({ retries: 0, signal: controller.signal }), procurementApi.getMigrationRolloutStatus({ retries: 0, signal: controller.signal })]).then(([overview, status]) => {
      if (active) setData({ overview, writable: status.active && Boolean(status.writeAccess?.active) });
    }).catch(() => { if (active) setFailed(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [revision]);
  return <main className="mx-auto w-full min-w-0 max-w-7xl space-y-5 py-2">
    <PageHeaderCard title="Dokumente" description="Der zentrale Eingang für Rechnungen, Bestellungen, Lieferantenbestätigungen und Lieferscheine."
      actions={<Button variant="outline" disabled={loading || interactionBusy} onClick={() => setRevision(value => value + 1)}><RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />Serverdaten aktualisieren</Button>} />
    <details className="text-xs leading-relaxed text-muted-foreground"><summary className="min-h-6 cursor-pointer font-medium">Datenbasis und Grenzen</summary><p className="mt-2">Gleicher Belegeingang wie im Einkauf. Erkannte Daten werden vor der Übernahme geprüft. Dies ist noch kein vollständiges Projektdateiarchiv; lokale Dateien bleiben unverändert.</p></details>
    {loading && <p role="status" className="rounded-lg border p-5 text-sm">Zentraler Dokumentenbereich wird geladen…</p>}
    {failed && <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">Serverdaten oder Schreibfreigabe konnten nicht sicher geladen werden. Bitte erneut aktualisieren. Keine lokalen Ersatzdaten und keine Schreibaktionen.</p>}
    {data && <ServerProcurementView view="documents" documentFilters={filters} onDocumentFiltersChange={setFilters} overview={data.overview} runtimeMode={data.writable ? 'server-write' : 'server-readonly'} currentUserRole={role} printSettings={printSettings} onInteractionChange={setInteractionBusy} onOverviewChange={overview => setData(current => current ? { ...current, overview } : null)} />}
  </main>;
}
