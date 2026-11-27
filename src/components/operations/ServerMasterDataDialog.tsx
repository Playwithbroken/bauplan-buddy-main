import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { findPossibleContactDuplicates, previewBusinessPartnerSignature, signatureFieldLabels, type LoadedContactForReview, type SignatureCandidate, type SignatureField, type SignaturePreview } from '@/domain/businessPartnerSignature';
import ServerMasterDataHistory from "@/components/operations/ServerMasterDataHistory";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BusinessPartnerRecord, CreateBusinessPartnerInput, UpdateBusinessPartnerInput, CreateProcurementSupplierInput, CreateProcurementInventoryItemInput, ProcurementMasterData, ChangeProcurementSupplierStatusInput, ProcurementSupplierRecord, ProcurementInventoryItemRecord, ChangeProcurementInventoryPriceInput } from "@/services/api/procurement.api";

export type MasterDataCreation = { kind: "partner"; input: CreateBusinessPartnerInput } | { kind: "partner-update"; id: string; input: UpdateBusinessPartnerInput } | { kind: "supplier"; input: CreateProcurementSupplierInput } | { kind: "item"; input: CreateProcurementInventoryItemInput } | { kind: "supplier-status"; id: string; input: ChangeProcurementSupplierStatusInput } | { kind: "item-price"; id: string; input: ChangeProcurementInventoryPriceInput };
type Props = { data: ProcurementMasterData; readOnly?: boolean; customersOnly?: boolean; onClose: () => void; onSave: (creation: MasterDataCreation) => Promise<void> };
const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const contactStatusLabels: Record<string,string> = { ACTIVE:'Aktiv', INACTIVE:'Inaktiv', BLOCKED:'Gesperrt', NEEDS_REVIEW:'Zu prüfen', ARCHIVED:'Archiviert' };
type ContactReviewTarget = { kind: 'partner' | 'supplier'; id: string };

export default function ServerMasterDataDialog({ data, readOnly = false, customersOnly = false, onClose, onSave }: Props) {
  const [history, setHistory] = useState<{ kind: "supplier" | "item"; entityId: string; label: string } | null>(null);
  const [kind, setKind] = useState<"partner" | "supplier" | "item">(customersOnly ? "partner" : "supplier");
  const [values, setValues] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [checkedEmail, setCheckedEmail] = useState("");
  const [contactError, setContactError] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusSupplier, setStatusSupplier] = useState<ProcurementSupplierRecord | null>(null);
  const [editingPartner, setEditingPartner] = useState<BusinessPartnerRecord | null>(null);
  const [priceItem, setPriceItem] = useState<ProcurementInventoryItemRecord | null>(null);
  const [newPrice, setNewPrice] = useState("");
  const [targetStatus, setTargetStatus] = useState<ProcurementSupplierRecord["status"]>("BLOCKED");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);
  const [contactReview, setContactReview] = useState<ContactReviewTarget | null>(null);
  const [signatureDirty, setSignatureDirty] = useState(false);
  const inFlight = useRef(false);
  const value = (key: string) => (values[key] ?? "").trim();
  const hasCreationInput = Object.values(values).some(value => value.trim()) || signatureDirty;
  const mayDiscardCreation = () => !hasCreationInput || window.confirm('Es gibt noch nicht gespeicherte Eingaben für eine Neuanlage. Beim Wechsel werden diese verworfen. Möchten Sie trotzdem wechseln?');
  const openContactReview = (target: ContactReviewTarget) => {
    if (inFlight.current) return;
    setHistory(null); setDuplicateConfirmed(false); setContactReview(target);
  };
  const loadedContacts = useMemo<LoadedContactForReview[]>(() => [
    ...(data.businessPartners ?? []).map(partner => ({
      id: `partner:${partner.id}`, kind: 'partner' as const, number: partner.number, name: partner.legalName, status: partner.status,
      revision: `${partner.version}:${partner.updatedAt}`, emails: [partner.email ?? '', ...partner.contacts.map(contact => contact.email ?? '')],
      roleLabel: partner.roles.map(role => role === 'CUSTOMER' ? 'Kunde' : 'Lieferant').join(' und '),
      roles: partner.roles,
      addresses: partner.addresses.filter(address => address.type === 'BILLING' || address.type === 'REGISTERED').map(address => [address.street, address.additionalLine, `${address.postalCode} ${address.city}`, address.countryCode].filter(Boolean).join('\n')),
    })),
    ...data.suppliers.map(supplier => ({ id: `supplier:${supplier.id}`, kind: 'supplier' as const, number: supplier.code, name: supplier.name, status: supplier.status, revision: supplier.updatedAt, emails: [supplier.email ?? ''], addresses: supplier.address ? [supplier.address] : [] })),
  ], [data]);
  const newContact = !readOnly && !editingPartner && !statusSupplier && !priceItem && kind !== 'item';
  const duplicateHints = newContact ? findPossibleContactDuplicates({
    name: value(kind === 'partner' ? 'legalName' : 'name'), emails: [value('email'), ...(kind === 'partner' ? [value('contactEmail')] : [])],
    address: kind === 'supplier' ? value('address') : ['street', 'postalCode', 'city', 'countryCode'].every(key => value(key)) ? [value('street'), value('additionalLine'), `${value('postalCode')} ${value('city')}`, value('countryCode')].filter(Boolean).join('\n') : '',
  }, loadedContacts) : [];
  const duplicateSnapshot = JSON.stringify({ kind, values, duplicateHints });
  useEffect(() => { setDuplicateConfirmed(false); }, [duplicateSnapshot]);
  // Loaded, company-scoped records only. An email match is a hint, never an identity proof or a write.
  const contactHints = !checkedEmail || kind === 'item' ? [] : kind === 'supplier'
    ? data.suppliers.filter(entry => entry.email?.trim().toLowerCase() === checkedEmail).map(entry => ({ id: entry.id, code: entry.code, name: entry.name, status: entry.status, address: entry.address || 'Keine Anschrift hinterlegt', email: entry.email || '', contact: entry.contactPerson || '' }))
    : (data.businessPartners ?? []).filter(entry => (!customersOnly || entry.roles.includes('CUSTOMER')) && [entry.email, ...entry.contacts.map(person => person.email)].some(email => email?.trim().toLowerCase() === checkedEmail)).map(entry => {
      const address = entry.addresses.find(address => address.type === 'BILLING') ?? entry.addresses.find(address => address.type === 'REGISTERED');
      return { id: entry.id, code: entry.number, name: entry.legalName, status: entry.status, address: address ? [address.street, [address.postalCode, address.city].filter(Boolean).join(' '), address.countryCode].filter(Boolean).join('\n') : 'Keine Rechnungsanschrift hinterlegt', email: entry.email || '', contact: entry.contacts.filter(person => person.email?.trim().toLowerCase() === checkedEmail).map(person => [person.firstName, person.lastName].filter(Boolean).join(' ')).join(', ') };
    });
  const field = (key: string, label: string, maxLength: number, inputMode?: "decimal" | "email") => <label className="text-sm" key={key}>{label}
    {key === 'address' ? <Textarea aria-label={label} maxLength={maxLength} rows={3} value={values[key] ?? ''} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} /> : <Input aria-label={label} maxLength={maxLength} inputMode={inputMode} value={values[key] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} />}
  </label>;
  const applySignature = (selected: Partial<Record<SignatureField, SignatureCandidate>>) => {
    if (readOnly || inFlight.current || attempted || editingPartner || statusSupplier || priceItem || kind === 'item') return;
    setValues(current => {
      const next = { ...current };
      for (const field of Object.keys(selected) as SignatureField[]) {
        const entry = selected[field]; if (!entry) continue;
        if (signatureTargetKeys(kind, field).some(key => current[key]?.trim())) continue;
        if (field === 'address') {
          if (!entry.address || !/^[A-Z]{2}$/.test(entry.address.countryCode ?? '')) continue;
          if (kind === 'supplier') next.address = entry.value;
          else Object.assign(next, entry.address);
        } else {
          const key = signatureTargetKeys(kind, field)[0]; if (key) next[key] = entry.value;
        }
      }
      return next;
    });
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (readOnly || inFlight.current || attempted) return;
    let creation: MasterDataCreation;
    if (priceItem) {
      const raw = newPrice.trim().replace(",", ".");
      const unitPrice = Number(raw);
      if (!/^\d+(?:\.\d{1,4})?$/.test(raw) || !Number.isFinite(unitPrice) || unitPrice * 10000 > Number.MAX_SAFE_INTEGER) {
        setError("Gültigen Nettopreis angeben (ab null, maximal vier Nachkommastellen)."); return;
      }
      if (unitPrice === Number(priceItem.unitPrice) || !reason.trim() || reason.trim().length > 500 || !confirmed || !priceItem.updatedAt) {
        setError("Anderen Preis wählen, Begründung angeben und die Preisänderung bestätigen."); return;
      }
      creation = { kind: "item-price", id: priceItem.id, input: { unitPrice, reason: reason.trim(), expectedUpdatedAt: priceItem.updatedAt, confirmation: "CHANGE_INVENTORY_PRICE" } };
    } else if (statusSupplier) {
      if (!reason.trim() || reason.trim().length > 500 || !confirmed || targetStatus === statusSupplier.status || !statusSupplier.updatedAt) {
        setError("Anderen Status wählen, Begründung angeben und die Änderung bestätigen."); return;
      }
      creation = { kind: "supplier-status", id: statusSupplier.id, input: { status: targetStatus, reason: reason.trim(), expectedUpdatedAt: statusSupplier.updatedAt, confirmation: "CHANGE_SUPPLIER_STATUS" } };
    } else {
    if (kind === "partner") {
      if (!value("legalName") || !value("number")) { setError("Bitte Firmenname und eindeutige Partnernummer angeben."); return; }
      if ((data.businessPartners ?? []).some((partner) => partner.id !== editingPartner?.id && partner.number.toLowerCase() === value("number").toLowerCase())) { setError("Diese Partnernummer ist bereits vorhanden."); return; }
      if (value("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value("email"))) { setError("Bitte eine gültige E-Mail-Adresse angeben."); return; }
      const paymentTermsDays = value("paymentTermsDays") ? Number(value("paymentTermsDays")) : undefined;
      if (paymentTermsDays !== undefined && (!Number.isInteger(paymentTermsDays) || paymentTermsDays < 0 || paymentTermsDays > 365)) { setError("Das Zahlungsziel muss zwischen 0 und 365 Tagen liegen."); return; }
      const hasBillingAddress = Boolean(value("street") || value("postalCode") || value("city"));
      const hasDeliveryAddress = Boolean(value("deliveryStreet") || value("deliveryPostalCode") || value("deliveryCity"));
      if (hasBillingAddress && (!value("street") || !value("postalCode") || !value("city"))) { setError("Für die Rechnungsadresse bitte Straße, PLZ und Ort vollständig angeben."); return; }
      if (hasDeliveryAddress && (!value("deliveryStreet") || !value("deliveryPostalCode") || !value("deliveryCity"))) { setError("Für die abweichende Lieferadresse bitte Straße, PLZ und Ort vollständig angeben."); return; }
      if ((value("countryCode") && !/^[A-Za-z]{2}$/.test(value("countryCode"))) || (value("deliveryCountryCode") && !/^[A-Za-z]{2}$/.test(value("deliveryCountryCode")))) { setError("Bitte einen zweistelligen Ländercode wie DE angeben."); return; }
      const hasContact = Boolean(value("contactFirstName") || value("contactLastName") || value("contactRole") || value("contactEmail") || value("contactPhone"));
      if (hasContact && !value("contactLastName")) { setError("Für den Ansprechpartner bitte mindestens den Nachnamen angeben."); return; }
      if (value("contactEmail") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value("contactEmail"))) { setError("Bitte eine gültige E-Mail-Adresse für den Ansprechpartner angeben."); return; }
      const role = value("partnerRole") || "CUSTOMER";
      const partnerInput: CreateBusinessPartnerInput = {
        number: value("number"), legalName: value("legalName"), displayName: value("displayName") || undefined,
        roles: role === "BOTH" ? ["CUSTOMER", "SUPPLIER"] : [role as "CUSTOMER" | "SUPPLIER"],
        vatId: value("vatId") || undefined, taxNumber: value("taxNumber") || undefined, email: value("email") || undefined,
        phone: value("phone") || undefined, website: value("website") || undefined, eInvoiceAddress: value("eInvoiceAddress") || undefined,
        eInvoiceAddressScheme: value("eInvoiceAddressScheme") || undefined, leitwegId: value("leitwegId") || undefined,
        paymentTermsDays, paymentTermsText: value("paymentTermsText") || undefined,
        addresses: [
          ...(hasBillingAddress ? [{ street: value("street"), additionalLine: value("additionalLine") || undefined, postalCode: value("postalCode"), city: value("city"), countryCode: value("countryCode") || "DE", type: "BILLING" as const, label: "Rechnungsadresse", isDefault: true }] : []),
          ...(hasDeliveryAddress ? [{ street: value("deliveryStreet"), additionalLine: value("deliveryAdditionalLine") || undefined, postalCode: value("deliveryPostalCode"), city: value("deliveryCity"), countryCode: value("deliveryCountryCode") || "DE", type: "DELIVERY" as const, label: value("deliveryAddressLabel") || "Lieferadresse", isDefault: false }] : []),
        ],
        contact: value("contactLastName") ? { firstName: value("contactFirstName") || undefined, lastName: value("contactLastName"), role: value("contactRole") || undefined, email: value("contactEmail") || undefined, phone: value("contactPhone") || undefined, isPrimary: true } : undefined,
      };
      creation = editingPartner
        ? { kind: "partner-update", id: editingPartner.id, input: { ...partnerInput, expectedVersion: editingPartner.version, confirmation: "UPDATE_BUSINESS_PARTNER" } }
        : { kind, input: partnerInput };
    } else {
    if (!value("name") || !value("code")) {
      setError("Bitte Name und eindeutige Nummer angeben."); return;
    }
    if (kind === "supplier") {
      if (data.suppliers.some((supplier) => supplier.code.toLowerCase() === value("code").toLowerCase())) {
        setError("Diese Lieferantennummer ist bereits vorhanden. Bestehenden Eintrag prüfen."); return;
      }
      if (value("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value("email"))) {
        setError("Bitte eine gültige E-Mail-Adresse angeben oder das Feld leer lassen."); return;
      }
      creation = { kind, input: { name: value("name"), code: value("code"),
        contactPerson: value("contactPerson") || undefined, email: value("email") || undefined,
        phone: value("phone") || undefined, address: value("address") || undefined, paymentTerms: value("paymentTerms") || undefined } };
    } else {
      if (data.inventoryItems.some((item) => item.sku.toLowerCase() === value("code").toLowerCase())) {
        setError("Diese Artikelnummer ist bereits vorhanden. Bestehenden Eintrag prüfen."); return;
      }
      const rawPrice = value("unitPrice").replace(",", ".");
      const unitPrice = Number(rawPrice);
      if (!value("category") || !value("unit") || !/^\d+(?:\.\d{1,4})?$/.test(rawPrice) || !Number.isFinite(unitPrice) || unitPrice * 10000 > Number.MAX_SAFE_INTEGER) {
        setError("Kategorie, Einheit und gültigen Nettopreis angeben (ab null, maximal vier Nachkommastellen)."); return;
      }
      if (value("supplierId") && !data.suppliers.some((supplier) => supplier.id === value("supplierId") && supplier.status === "ACTIVE")) {
        setError("Bitte einen aktiven Lieferanten auswählen oder die Zuordnung leer lassen."); return;
      }
      creation = { kind, input: { sku: value("code"), name: value("name"), category: value("category"), unit: value("unit"), unitPrice, supplierId: value("supplierId") || undefined } };
    }
    }
    }
    if ((creation.kind === 'partner' || creation.kind === 'supplier') && duplicateHints.length && !duplicateConfirmed) {
      setError('Bitte vorhandene Kontakthinweise prüfen und eine neue Anlage ausdrücklich bestätigen. Es wurde nichts gespeichert.'); return;
    }
    if ((creation.kind === 'supplier-status' || creation.kind === 'item-price') && !mayDiscardCreation()) return;
    inFlight.current = true;
    setSaving(true); setError(null);
    try {
      await onSave(creation);
      setAttempted(true);
    } catch {
      setAttempted(true);
      setError(priceItem ? "Preisänderung nicht bestätigt. Dialog schließen, Serverbestand neu laden und Artikelpreis prüfen, bevor erneut geändert wird." : statusSupplier ? "Statusänderung nicht bestätigt. Dialog schließen, Serverbestand neu laden und Lieferantenstatus prüfen, bevor erneut geändert wird." : "Anlage nicht bestätigt. Dialog schließen, Serverbestand neu laden und Stammdaten nach dieser Nummer prüfen, bevor erneut angelegt wird.");
    } finally { inFlight.current = false; setSaving(false); }
  };
  const query = search.trim().toLowerCase();
  const entries = kind === "partner"
    ? (data.businessPartners ?? []).filter(partner => !customersOnly || partner.roles.includes("CUSTOMER")).map((partner) => ({ id: partner.id, code: partner.number, name: partner.displayName ?? partner.legalName, detail: `${partner.roles.map((role) => role === "CUSTOMER" ? "Kunde" : "Lieferant").join(" + ")} · ${partner.status}` }))
    : kind === "supplier"
    ? data.suppliers.map((supplier) => ({ id: supplier.id, code: supplier.code, name: supplier.name, detail: supplier.status }))
    : data.inventoryItems.map((item) => ({ id: item.id, code: item.sku, name: item.name, detail: `${item.category} · ${item.unitPrice} EUR / ${item.unit}` }));
  const filtered = entries.filter((entry) => `${entry.code} ${entry.name}`.toLowerCase().includes(query));

  return <Dialog open onOpenChange={(open) => { if (!open && !inFlight.current) onClose(); }}>
    <DialogContent resizable className="max-h-[90vh] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{customersOnly ? "Zentrale Kundenstammdaten" : "Zentrale Firmen- und Artikelstammdaten"}</DialogTitle>
        <DialogDescription>{customersOnly ? "Kunden und Ansprechpartner zentral pflegen. Rechnungs- und Lieferadresse werden getrennt gespeichert; bestehende Belege behalten ihre gespeicherten Adressen. Die Liste enthält auch gesperrte und archivierte Kunden." : readOnly ? "Schreibgeschützte Admin-Ansicht für Firmen, Lieferanten, Kunden, Artikel und Historie." : "Zentrale Verwaltung für Kunden, Lieferanten und Artikel. Diese Daten bilden die verlässliche Grundlage für Angebote, Projekte, Bestellungen, Rechnungen und Lieferscheine."}</DialogDescription>
      </DialogHeader>
      {contactReview ? <ContactReviewPanel target={contactReview} data={data} onBack={() => { setContactReview(null); setDuplicateConfirmed(false); }} /> : null}
      <div hidden={Boolean(contactReview)} className={contactReview ? 'hidden' : 'min-w-0 space-y-4'}>
      {!customersOnly && <label className="text-sm">Stammdatenart
        <select aria-label="Stammdatenart" className={selectClass} value={kind} disabled={saving || attempted || Boolean(statusSupplier || priceItem || editingPartner)} onChange={(event) => { if (!mayDiscardCreation()) return; setKind(event.target.value as typeof kind); setValues({}); setSignatureDirty(false); setError(null); setSearch(""); }}>
          <option value="partner">Kunden &amp; Geschäftspartner</option><option value="supplier">Lieferanten (Einkauf)</option><option value="item">Artikel</option>
        </select>
      </label>}
      <section className="space-y-2 rounded-md border p-3">
        <h3 className="text-sm font-medium">Vorhandene {kind === "partner" ? "Geschäftspartner" : kind === "supplier" ? "Lieferanten" : "Artikel"} ({entries.length})</h3>
        <Input aria-label="Stammdaten suchen" placeholder="Name oder Nummer suchen" value={search} onChange={(event) => setSearch(event.target.value)} />
        {kind !== 'item' ? <details className="min-w-0 rounded-md border p-3">
          <summary className="cursor-pointer py-1 text-sm font-medium">Mit E-Mail vorhandene Kontakte finden</summary>
          <div className="mt-3 min-w-0 space-y-3">
            <p className="text-sm text-muted-foreground">Prüft den geladenen {kind === 'supplier' ? 'Lieferantenbestand' : customersOnly ? 'Kundenbestand' : 'Geschäftspartnerbestand'} Ihrer Firma einschließlich gespeicherter Ansprechpartner. Keine externe Suche. Eine gleiche E-Mail bestätigt noch keine Firmenidentität.</p>
            <label className="block min-w-0 space-y-2 text-sm">E-Mail für Kontaktsuche<Input type="email" maxLength={254} value={contactEmail} onChange={event => { setContactEmail(event.target.value); setCheckedEmail(''); setContactError(''); }} /></label>
            <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={() => { const email = contactEmail.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setCheckedEmail(''); setContactError('Bitte eine gültige E-Mail für die Suche eingeben.'); return; } setCheckedEmail(email); setContactError(''); }}>Kontakte prüfen</Button>
            {contactError ? <p role="alert" className="text-sm text-destructive">{contactError}</p> : null}
            {checkedEmail ? <><p role="status" className="text-sm">{contactHints.length ? `${contactHints.length} mögliche Zuordnungen. Name, Anschrift und Status prüfen; es wurde nichts verbunden oder gespeichert.` : 'Kein Treffer im geladenen Bestand. Firmenname und Anschrift selbst eintragen; aus der E-Mail werden keine Firmendaten erraten.'}</p>
              {contactHints.slice(0, 10).map(hint => <article key={hint.id} aria-label={`Kontakthinweis ${hint.code}`} className="min-w-0 space-y-2 rounded-md border bg-muted/10 p-3 text-sm [overflow-wrap:anywhere]">
                <h4 className="font-semibold">{hint.code} · {hint.name}</h4><p>Status: {contactStatusLabels[hint.status] ?? 'Unbekannt – vor Nutzung prüfen'}</p><address className="whitespace-pre-line not-italic">{hint.address}</address>{hint.email ? <p>{hint.email}</p> : null}{hint.contact ? <p>Ansprechpartner: {hint.contact}</p> : null}
                <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={saving} aria-label={`Kontakthinweis ${hint.code} ansehen`} onClick={() => openContactReview({ kind: kind === 'supplier' ? 'supplier' : 'partner', id: hint.id })}>Eintrag prüfen</Button>
              </article>)}{contactHints.length > 10 ? <p className="text-xs text-muted-foreground">Die ersten zehn Treffer werden angezeigt. Weitere Einträge über die Bestandssuche prüfen.</p> : null}
            </> : null}
          </div>
        </details> : null}
        <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">{filtered.map((entry) => <li key={entry.id}>{kind === 'item' ? <span className="font-medium">{entry.code} · {entry.name}</span> : <Button type="button" variant="link" className="h-auto min-h-11 max-w-full whitespace-normal p-0 text-left font-medium" disabled={saving} aria-label={`Bestandseintrag ${entry.code} ansehen`} onClick={() => openContactReview({ kind, id: entry.id })}>{entry.code} · {entry.name}</Button>}<span className="ml-2 text-muted-foreground">{entry.detail}</span>
          {kind !== "partner" ? <Button type="button" size="sm" variant="ghost" onClick={() => setHistory({ kind, entityId: entry.id, label: `${entry.code} · ${entry.name}` })}>Historie {entry.code}</Button> : null}
          {!readOnly && kind === "partner" ? <Button type="button" size="sm" variant="outline" disabled={saving || attempted || Boolean(editingPartner)} onClick={() => {
            if (!mayDiscardCreation()) return;
            setSignatureDirty(false);
            const partner = (data.businessPartners ?? []).find((candidate) => candidate.id === entry.id)!; const billing = partner.addresses.find((candidate) => candidate.type === "BILLING") ?? partner.addresses.find((candidate) => candidate.type === "REGISTERED") ?? partner.addresses.find((candidate) => candidate.isDefault && candidate.type !== "DELIVERY"); const delivery = partner.addresses.find((candidate) => candidate.type === "DELIVERY"); const contact = partner.contacts.find((candidate) => candidate.isPrimary) ?? partner.contacts[0];
            setEditingPartner(partner); setValues({ number: partner.number, legalName: partner.legalName, displayName: partner.displayName ?? "", partnerRole: partner.roles.length === 2 ? "BOTH" : partner.roles[0], vatId: partner.vatId ?? "", taxNumber: partner.taxNumber ?? "", email: partner.email ?? "", phone: partner.phone ?? "", website: partner.website ?? "", paymentTermsDays: partner.paymentTermsDays?.toString() ?? "", paymentTermsText: partner.paymentTermsText ?? "", leitwegId: partner.leitwegId ?? "", eInvoiceAddress: partner.eInvoiceAddress ?? "", eInvoiceAddressScheme: partner.eInvoiceAddressScheme ?? "", street: billing?.street ?? "", additionalLine: billing?.additionalLine ?? "", postalCode: billing?.postalCode ?? "", city: billing?.city ?? "", countryCode: billing?.countryCode ?? "DE", deliveryAddressLabel: delivery?.label ?? "Lieferadresse", deliveryStreet: delivery?.street ?? "", deliveryAdditionalLine: delivery?.additionalLine ?? "", deliveryPostalCode: delivery?.postalCode ?? "", deliveryCity: delivery?.city ?? "", deliveryCountryCode: delivery?.countryCode ?? "DE", contactFirstName: contact?.firstName ?? "", contactLastName: contact?.lastName ?? "", contactRole: contact?.role ?? "", contactEmail: contact?.email ?? "", contactPhone: contact?.phone ?? "" }); setError(null);
          }}>Bearbeiten {entry.code}</Button> : null}
          {!readOnly && kind !== "partner" && (kind === "supplier" ? <Button type="button" size="sm" variant="outline" disabled={saving || attempted || Boolean(statusSupplier) || !data.suppliers.find((supplier) => supplier.id === entry.id)?.updatedAt} onClick={() => {
            const supplier = data.suppliers.find((candidate) => candidate.id === entry.id)!;
            setStatusSupplier(supplier); setTargetStatus(supplier.status === "ACTIVE" ? "BLOCKED" : "ACTIVE"); setReason(""); setConfirmed(false); setError(null);
          }}>Status ändern {entry.code}</Button> : <Button type="button" size="sm" variant="outline" disabled={saving || attempted || Boolean(priceItem) || !data.inventoryItems.find((item) => item.id === entry.id)?.updatedAt} onClick={() => {
            const item = data.inventoryItems.find((candidate) => candidate.id === entry.id)!;
            setPriceItem(item); setNewPrice(item.unitPrice); setReason(""); setConfirmed(false); setError(null);
          }}>Preis ändern {entry.code}</Button>)}
        </li>)}</ul>
        {!filtered.length ? <p className="text-sm text-muted-foreground">Keine passenden Einträge.</p> : null}
      </section>
      {history ? <ServerMasterDataHistory key={`${history.kind}-${history.entityId}`} {...history} onClose={() => setHistory(null)} /> : null}
      {!readOnly && kind !== 'item' && !editingPartner ? <div hidden={Boolean(statusSupplier || priceItem)} className={statusSupplier || priceItem ? 'hidden' : 'min-w-0'}><SignatureDraftPanel key={kind} kind={kind} occupied={values} disabled={saving || attempted || Boolean(statusSupplier || priceItem)} onApply={applySignature} onDraftPresenceChange={setSignatureDirty} /></div> : null}
      {readOnly ? <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Schließen</Button></DialogFooter> : <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        {priceItem ? <fieldset disabled={saving || attempted} className="space-y-3 rounded-md border p-3">
          <h3 className="text-sm font-medium">Preis für {priceItem.sku} · {priceItem.name} ändern</h3>
          <p className="text-sm">Bisher: {priceItem.unitPrice} EUR netto / {priceItem.unit}. Die Änderung gilt als Vorgabe beim erneuten Laden der Bestellauswahl. Bereits offene Formulare, gespeicherte Bestellungen und Rechnungen werden nicht umgepreist.</p>
          <label className="block text-sm">Neuer Nettopreis (EUR)
            <Input aria-label="Neuer Nettopreis (EUR)" inputMode="decimal" maxLength={24} value={newPrice} onChange={(event) => { setNewPrice(event.target.value); setConfirmed(false); }} />
          </label>
          <label className="block text-sm">Begründung
            <Input aria-label="Begründung" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />Ich bestätige die Preisänderung.</label>
          <Button type="button" variant="outline" onClick={() => { setPriceItem(null); setError(null); }}>Preisänderung abbrechen</Button>
        </fieldset> : statusSupplier ? <fieldset disabled={saving || attempted} className="space-y-3 rounded-md border p-3">
          <h3 className="text-sm font-medium">Status für {statusSupplier.code} · {statusSupplier.name} ändern</h3>
          <p className="text-sm">Aktuell: {statusSupplier.status}. Inaktive oder gesperrte Lieferanten sind für neue Bestellungen und Bestellfreigaben gesperrt. Bestehende Lieferungen und Rechnungen bleiben bearbeitbar; nichts wird automatisch storniert.</p>
          <label className="block text-sm">Neuer Lieferantenstatus
            <select aria-label="Neuer Lieferantenstatus" className={selectClass} value={targetStatus} onChange={(event) => setTargetStatus(event.target.value as typeof targetStatus)}>
              <option value="ACTIVE">Aktiv</option><option value="INACTIVE">Inaktiv</option><option value="BLOCKED">Gesperrt</option>
            </select>
          </label>
          <label className="block text-sm">Begründung
            <Input aria-label="Begründung" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />Ich bestätige die Statusänderung.</label>
          <Button type="button" variant="outline" onClick={() => { setStatusSupplier(null); setError(null); }}>Statusänderung abbrechen</Button>
        </fieldset> : <>
        <h3 className="text-sm font-medium">{kind === "partner" ? editingPartner ? `${editingPartner.number} bearbeiten` : "Neuen Kunden oder Geschäftspartner anlegen" : kind === "supplier" ? "Neuen Lieferanten anlegen" : "Neuen Artikel anlegen"}</h3>
        <fieldset disabled={saving || attempted} className="grid gap-3 dialog-sm:grid-cols-2">
          {kind === "partner" ? <>
            {field("number", "Partnernummer", 80)}{field("legalName", "Rechtlicher Firmenname", 200)}
            {field("displayName", "Kurzname (optional)", 200)}
            <label className="text-sm">Rolle
              <select aria-label="Rolle" disabled={customersOnly} className={selectClass} value={values.partnerRole ?? "CUSTOMER"} onChange={(event) => setValues((current) => ({ ...current, partnerRole: event.target.value }))}>
                <option value="CUSTOMER">Kunde</option><option value="SUPPLIER">Lieferant</option><option value="BOTH">Kunde und Lieferant</option>
              </select>
            </label>
            {field("vatId", "USt-IdNr. (optional)", 40)}{field("taxNumber", "Steuernummer (optional)", 60)}
            {field("email", "Firmen-E-Mail (optional)", 254, "email")}{field("phone", "Telefon (optional)", 80)}
            {field("website", "Webseite (optional)", 300)}{field("paymentTermsDays", "Zahlungsziel in Tagen", 3, "decimal")}
            {field("paymentTermsText", "Zahlungsbedingungen (optional)", 500)}{field("leitwegId", "Leitweg-ID (optional)", 100)}
            {field("eInvoiceAddress", "E-Rechnungsadresse (optional)", 254)}{field("eInvoiceAddressScheme", "E-Rechnungsschema (optional)", 40)}
            <h4 className="font-medium dialog-sm:col-span-2">Rechnungsadresse</h4>
            {field("street", "Rechnungsadresse: Straße und Hausnummer", 200)}{field("additionalLine", "Rechnungsadresse: Zusatz (optional)", 200)}
            {field("postalCode", "Rechnungsadresse: PLZ", 20)}{field("city", "Rechnungsadresse: Ort", 120)}{field("countryCode", "Rechnungsadresse: Ländercode", 2)}
            <h4 className="mt-2 border-t pt-3 font-medium dialog-sm:col-span-2">Abweichende Lieferadresse (optional)</h4>
            {field("deliveryAddressLabel", "Bezeichnung, z. B. Baustelle oder Lager", 100)}{field("deliveryStreet", "Lieferadresse: Straße und Hausnummer", 200)}
            {field("deliveryAdditionalLine", "Lieferadresse: Zusatz (optional)", 200)}{field("deliveryPostalCode", "Lieferadresse: PLZ", 20)}
            {field("deliveryCity", "Lieferadresse: Ort", 120)}{field("deliveryCountryCode", "Lieferadresse: Ländercode", 2)}
            {field("contactFirstName", "Ansprechpartner Vorname", 100)}{field("contactLastName", "Ansprechpartner Nachname", 100)}
            {field("contactRole", "Funktion (optional)", 120)}{field("contactEmail", "Ansprechpartner E-Mail", 254, "email")}{field("contactPhone", "Ansprechpartner Telefon", 80)}
          </> : <>
          {field("code", kind === "supplier" ? "Lieferantennummer" : "Artikelnummer", 80)}
          {field("name", "Name", 200)}
          {kind === "supplier" ? <>
            {field("contactPerson", "Ansprechpartner (optional)", 200)}
            {field("email", "E-Mail (optional)", 254, "email")}
            {field("phone", "Telefon (optional)", 80)}
            {field("address", "Anschrift (optional)", 1000)}
            {field("paymentTerms", "Zahlungsbedingungen (Notiz)", 500)}
          </> : <>
            {field("category", "Kategorie", 120)}{field("unit", "Einheit", 30)}
            {field("unitPrice", "Nettopreis je Einheit (EUR)", 24, "decimal")}
            <label className="text-sm">Standardlieferant (optional)
              <select aria-label="Standardlieferant (optional)" className={selectClass} value={values.supplierId ?? ""} onChange={(event) => setValues((current) => ({ ...current, supplierId: event.target.value }))}>
                <option value="">Keine Zuordnung</option>
                {data.suppliers.filter((supplier) => supplier.status === "ACTIVE").map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.code} · {supplier.name}</option>)}
              </select>
            </label>
          </>}
          </>}
          {editingPartner ? <Button type="button" variant="outline" onClick={() => { setEditingPartner(null); setValues({}); setError(null); }}>Bearbeitung abbrechen</Button> : null}
        </fieldset>
        </>}
        <p className="text-xs text-muted-foreground">Keine Lagerbuchung, Bestellung oder Nachricht wird ausgelöst. Zahlungsbedingungen sind nur eine Notiz und setzen keine Rechnungsfälligkeit.</p>
        {newContact && duplicateHints.length ? <fieldset data-autosave-ignore disabled={saving || attempted} aria-label="Vorhandene Kontakte vor Neuanlage prüfen" className="min-w-0 space-y-3 rounded-md border border-amber-500/50 bg-amber-50/30 p-3 text-sm dark:bg-amber-950/10">
          <legend className="px-1 font-medium">Möglicherweise schon vorhanden</legend>
          <p>{duplicateHints.length} Hinweise im geladenen Firmenbestand. Name, Anschrift, Status und vorhandene Rolle prüfen. Eine gemeinsame E-Mail oder ein gleicher Name bestätigt noch keine Identität.</p>
          <div className="max-h-80 min-w-0 space-y-3 overflow-y-auto">{duplicateHints.slice(0, 10).map(({record,reasons}) => <article key={record.id} aria-label={`Möglicher vorhandener Kontakt ${record.number} · ${record.kind === 'supplier' ? 'Einkauf' : 'Geschäftspartner'}`} className="min-w-0 space-y-2 rounded-md border bg-background p-3 [overflow-wrap:anywhere]">
            <p className="font-semibold">{record.number} · {record.name}</p><p>{record.roleLabel || (record.kind === 'supplier' ? 'Lieferant (Einkauf)' : 'Geschäftspartner')} · {contactStatusLabels[record.status] ?? 'Status prüfen'}</p>
            <p className="text-xs text-muted-foreground">{reasons.map(reason => reason === 'email' ? 'Gleiche E-Mail im Firmen- oder Ansprechpartnerfeld' : reason === 'name-address' ? 'Gleicher Firmenname und gleiche Anschrift' : 'Gleicher Firmenname; Anschrift gesondert prüfen').join(' · ')}</p>
            {record.addresses[0] ? <address className="whitespace-pre-line not-italic">{record.addresses[0]}</address> : <p>Keine Rechnungsanschrift hinterlegt.</p>}
            {[...new Set(record.emails.filter(Boolean))].slice(0, 3).map(email => <p key={email}>{email}</p>)}
            <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" aria-label={`Vorhandenen Kontakt ${record.number} prüfen · ${record.kind === 'supplier' ? 'Einkauf' : 'Geschäftspartner'}`} onClick={() => openContactReview({ kind: record.kind, id: record.id.slice(record.kind.length + 1) })}>Eintrag prüfen</Button>
          </article>)}</div>
          {duplicateHints.length > 10 ? <p className="text-xs text-muted-foreground">Die ersten zehn Hinweise werden angezeigt. Weitere Einträge in der Bestandsliste prüfen.</p> : null}
          <label className="flex min-w-0 items-start gap-2"><input type="checkbox" className="mt-1 shrink-0" aria-label="Vorhandene Kontakthinweise geprüft und neue Anlage bestätigen" checked={duplicateConfirmed} onChange={event => { setDuplicateConfirmed(event.target.checked); setError(null); }} /><span>Ich habe die Hinweise geprüft und möchte bewusst einen neuen Datensatz anlegen.</span></label>
        </fieldset> : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Schließen</Button>
          <Button type="submit" disabled={saving || attempted || (newContact && duplicateHints.length > 0 && !duplicateConfirmed)}>{saving ? statusSupplier || priceItem || editingPartner ? "Wird gespeichert…" : "Wird angelegt…" : priceItem ? "Artikelpreis speichern" : statusSupplier ? "Lieferantenstatus speichern" : kind === "partner" ? editingPartner ? "Geschäftspartner speichern" : "Geschäftspartner anlegen" : kind === "supplier" ? "Lieferant zentral anlegen" : "Artikel zentral anlegen"}</Button>
        </DialogFooter>
      </form>}
      </div>
    </DialogContent>
  </Dialog>;
}

function ContactReviewPanel({ target, data, onBack }: { target: ContactReviewTarget; data: ProcurementMasterData; onBack: () => void }) {
  const partner = target.kind === 'partner' ? (data.businessPartners ?? []).find(entry => entry.id === target.id) : undefined;
  const supplier = target.kind === 'supplier' ? data.suppliers.find(entry => entry.id === target.id) : undefined;
  const record = partner ?? supplier;
  return <section aria-label="Gespeicherten Kontakt prüfen" className="min-w-0 space-y-4 p-4 text-sm [overflow-wrap:anywhere]">
    <p className="leading-relaxed text-muted-foreground">Ansicht aus dem geladenen Firmenbestand. Ihre begonnenen Eingaben bleiben erhalten. Es werden keine Daten übernommen oder verändert.</p>
    {!record ? <p role="alert" className="rounded-md border border-destructive/40 p-3">Dieser Eintrag ist im aktuellen Datenstand nicht mehr verfügbar. Zum Formular zurückkehren und den Bestand bei Bedarf neu laden.</p> : <>
      <div className="min-w-0 space-y-2 rounded-md border bg-muted/10 p-4">
        <p className="text-base font-semibold">{partner ? `${partner.number} · ${partner.legalName}` : `${supplier!.code} · ${supplier!.name}`}</p>
        <p>{partner ? partner.roles.map(role => role === 'CUSTOMER' ? 'Kunde' : 'Lieferant').join(' und ') : 'Lieferant (Einkauf)'} · {contactStatusLabels[record.status] ?? 'Status prüfen'}</p>
        {partner?.displayName && partner.displayName !== partner.legalName ? <p>{partner.displayName}</p> : null}
        <dl className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
          <div><dt className="font-medium">Firmen-E-Mail</dt><dd>{record.email || 'Nicht hinterlegt'}</dd></div>
          <div><dt className="font-medium">Telefon</dt><dd>{record.phone || 'Nicht hinterlegt'}</dd></div>
          {partner?.website ? <div className="col-span-full"><dt className="font-medium">Webseite</dt><dd>{partner.website}</dd></div> : null}
        </dl>
      </div>
      <section aria-label="Gespeicherte Anschriften" className="min-w-0 space-y-3">
        <p className="font-semibold">Anschriften</p>
        {partner ? partner.addresses.length ? <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">{partner.addresses.map(address => <div key={address.id} className="min-w-0 space-y-2 rounded-md border p-3">
          <p className="font-medium">{({ BILLING: 'Rechnungsanschrift', REGISTERED: 'Firmensitz', DELIVERY: 'Lieferanschrift', OTHER: 'Weitere Anschrift' })[address.type]}{address.label ? ` · ${address.label}` : ''}</p>
          <address className="not-italic leading-relaxed"><div>{partner.legalName}</div><div>{address.street}</div>{address.additionalLine ? <div>{address.additionalLine}</div> : null}<div>{address.postalCode} {address.city}</div><div>{address.countryCode}</div></address>
        </div>)}</div> : <p className="text-muted-foreground">Keine Anschriften hinterlegt.</p> : <address className="whitespace-pre-line rounded-md border p-3 not-italic">{supplier!.address || 'Keine Anschrift hinterlegt.'}</address>}
      </section>
      <section aria-label="Gespeicherte Ansprechpartner" className="min-w-0 space-y-3">
        <p className="font-semibold">Ansprechpartner</p>
        {partner ? partner.contacts.length ? <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">{partner.contacts.map(contact => <div key={contact.id} className="min-w-0 space-y-1 rounded-md border p-3"><p className="font-medium">{[contact.firstName, contact.lastName].filter(Boolean).join(' ')}{contact.isPrimary ? ' · Hauptkontakt' : ''}</p>{contact.role ? <p>{contact.role}</p> : null}<p>{contact.email || 'Keine E-Mail hinterlegt'}</p><p>{contact.phone || 'Kein Telefon hinterlegt'}</p></div>)}</div> : <p className="text-muted-foreground">Keine Ansprechpartner hinterlegt.</p> : <p>{supplier!.contactPerson || 'Kein Ansprechpartner hinterlegt.'}</p>}
      </section>
    </>}
    <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={onBack}>Zum begonnenen Formular zurück</Button>
  </section>;
}

function signatureTargetKeys(kind: 'partner' | 'supplier', field: SignatureField): string[] {
  if (field === 'address') return kind === 'supplier' ? ['address'] : ['street', 'postalCode', 'city', 'countryCode', 'additionalLine'];
  if (field === 'companyName') return [kind === 'supplier' ? 'name' : 'legalName'];
  if (field === 'contactName') return kind === 'supplier' ? ['contactPerson'] : [];
  if (field === 'website' && kind === 'supplier') return [];
  return [field];
}

function SignatureDraftPanel({ kind, occupied, disabled, onApply, onDraftPresenceChange }: {
  kind: 'partner' | 'supplier'; occupied: Record<string, string>; disabled: boolean;
  onApply: (selected: Partial<Record<SignatureField, SignatureCandidate>>) => void;
  onDraftPresenceChange: (present: boolean) => void;
}) {
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<SignaturePreview | null>(null);
  const [selected, setSelected] = useState<Partial<Record<SignatureField, string>>>({});
  const [country, setCountry] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const occupiedSnapshot = JSON.stringify(occupied);
  useEffect(() => { setReviewed(false); }, [occupiedSnapshot]);
  const blocked = (field: SignatureField) => signatureTargetKeys(kind, field).some(key => occupied[key]?.trim());
  const fields = (Object.keys(signatureFieldLabels) as SignatureField[]).filter(field => signatureTargetKeys(kind, field).length && preview?.fields[field].length);
  const chosen: Partial<Record<SignatureField, SignatureCandidate>> = {};
  for (const field of fields) {
    const index = selected[field];
    if (!blocked(field) && index !== undefined && index !== '' && preview?.fields[field][Number(index)]) chosen[field] = preview.fields[field][Number(index)];
  }
  const countryValid = !chosen.address || /^[A-Z]{2}$/.test(country);
  const check = () => {
    if (disabled) return;
    setError(''); setNotice(''); setReviewed(false); setPreview(null); setSelected({}); setCountry('');
    try {
      const next = previewBusinessPartnerSignature(source);
      setPreview(next);
      setSelected(Object.fromEntries((Object.keys(next.fields) as SignatureField[]).map(field => [field, next.fields[field].length === 1 ? '0' : ''])));
      setCountry(next.fields.address.length === 1 ? next.fields.address[0].address?.countryCode ?? '' : '');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Die Signatur konnte nicht gelesen werden.'); }
  };
  const apply = () => {
    if (disabled || !reviewed || !countryValid || !Object.keys(chosen).length) return;
    const result = { ...chosen };
    if (chosen.address?.address) {
      const address = { ...chosen.address.address, countryCode: country };
      result.address = { ...chosen.address, address, value: [address.street, `${address.postalCode} ${address.city}`, country].join('\n') };
    }
    onApply(result); setReviewed(false); setNotice('Leere Felder im Entwurf ergänzt. Bitte vor dem Anlegen nochmals prüfen. Es wurde noch nichts gespeichert.');
  };
  return <details className="min-w-0 rounded-md border p-3">
    <summary className="cursor-pointer py-1 text-sm font-medium">Neue Kontaktdaten aus einer Signatur vorbereiten</summary>
    <section aria-label="Signatur für neue Kontaktdaten" className="mt-3 min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      <p className="leading-relaxed text-muted-foreground">Fügen Sie nur die gewünschte Textsignatur ein. Prüfen Sie Vorschläge und Fundstellen; ergänzt werden ausschließlich leere Felder. Die Rechnungsanschrift bitte selbst bestätigen.</p>
      <fieldset disabled={disabled} className="min-w-0 space-y-3">
        <label className="block min-w-0 space-y-2">E-Mail-Signatur als Text<Textarea aria-label="E-Mail-Signatur als Text" data-autosave-key="contact-signature-source" rows={5} maxLength={12000} value={source} onChange={event => { setSource(event.target.value); onDraftPresenceChange(Boolean(event.target.value.trim())); setPreview(null); setSelected({}); setCountry(''); setReviewed(false); setError(''); setNotice(''); }} /></label>
        <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={check}>Signatur prüfen</Button>
      </fieldset>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {notice ? <p role="status" className="text-sm">{notice}</p> : null}
      {preview ? <fieldset data-autosave-ignore disabled={disabled} className="min-w-0 space-y-4 rounded-md border bg-muted/10 p-3">
        <legend className="px-1 text-sm font-medium">Erkannte Angaben prüfen</legend>
        {preview.warnings.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{preview.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul> : null}
        {fields.map(field => {
          const entries = preview.fields[field]; const entry = selected[field] !== '' && selected[field] !== undefined ? entries[Number(selected[field])] : undefined;
          return <div key={field} className="min-w-0 space-y-2 rounded-md border bg-background p-3">
            <label className="block min-w-0 space-y-2 font-medium">{signatureFieldLabels[field]}<select aria-label={`Vorschlag für ${signatureFieldLabels[field]}`} className="block min-h-11 w-full min-w-0 rounded-md border bg-background px-3 font-normal" value={selected[field] ?? ''} disabled={disabled || blocked(field)} onChange={event => { const value = event.target.value; setSelected(current => ({ ...current, [field]: value })); setReviewed(false); setNotice(''); if (field === 'address') setCountry(value === '' ? '' : entries[Number(value)]?.address?.countryCode ?? ''); }}><option value="">Nicht übernehmen</option>{entries.map((candidate, index) => <option key={index} value={String(index)}>{candidate.value.replace(/\n/g, ', ')}</option>)}</select></label>
            {blocked(field) ? <p className="text-xs text-muted-foreground">Im Formular bereits ausgefüllt. Diese Angaben bleiben erhalten.</p> : null}
            {entry ? <><p className="whitespace-pre-line text-sm">{entry.value}</p><details className="text-xs text-muted-foreground"><summary className="cursor-pointer py-1">Fundstelle · Zeile {entry.lines.join(', ')}</summary><p className="mt-2 whitespace-pre-wrap leading-relaxed">{entry.source}</p></details></> : null}
            {field === 'address' && entry && !blocked(field) ? <label className="block min-w-0 space-y-2">Land für diese Anschrift<Input aria-label="Land für diese Anschrift" maxLength={2} value={country} placeholder="z. B. DE" onChange={event => { setCountry(event.target.value.trim().toUpperCase()); setReviewed(false); }} /><span className="block text-xs text-muted-foreground">Zweistelligen Ländercode bestätigen. Anschriften werden als zusammengehöriger Block übernommen.</span></label> : null}
          </div>;
        })}
        {!fields.length ? <p>Für dieses Formular wurden keine passenden Angaben erkannt.</p> : null}
        {chosen.address && !countryValid ? <p className="text-sm">Für die ausgewählte Anschrift bitte den Ländercode ergänzen oder die Anschrift abwählen.</p> : null}
        <label className="flex min-w-0 items-start gap-2"><input type="checkbox" className="mt-1 shrink-0" aria-label="Angaben aus der Signatur geprüft" checked={reviewed} onChange={event => setReviewed(event.target.checked)} /><span>Ich habe die ausgewählten Angaben und ihre Fundstellen geprüft.</span></label>
        <Button type="button" className="h-auto min-h-11 whitespace-normal" disabled={disabled || !reviewed || !countryValid || !Object.keys(chosen).length} onClick={apply}>Auswahl in den Entwurf übernehmen</Button>
      </fieldset> : null}
    </section>
  </details>;
}
