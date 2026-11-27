import { expect, test, type Dialog, type Page } from "@playwright/test";
import * as XLSX from "@e965/xlsx";
import { jsPDF } from "jspdf";
import { zipSync } from "fflate";
import { readFile } from "node:fs/promises";
import {
  buildInvoiceAuditHashPayload,
  calculateLocalAuditHash,
} from "../src/domain/invoiceAuditConsistency";

const coreRoutes = [
  { path: "/#/dashboard", title: "Dashboard" },
  { path: "/#/projects", title: "Projekte" },
  { path: "/#/quotes", title: "Angebote" },
  { path: "/#/invoices", title: "Rechnungen" },
  { path: "/#/calendar", title: "Kalender" },
  { path: "/#/operations", title: "Einkauf und Lieferungen" },
  { path: "/#/customers", title: "Kunden" },
  { path: "/#/documents", title: "Dokumente" },
  { path: "/#/settings", title: "Einstellungen" },
  { path: "/#/access-control", title: "Rollen und Berechtigungen" },
];

const entityFlows = [
  {
    path: "/#/projects",
    addLabel: "Projekt anlegen",
    placeholder: "Projektname eingeben",
    title: "E2E Beta Projekt",
    status: "Pausiert",
  },
  {
    path: "/#/quotes",
    addLabel: "Angebot anlegen",
    placeholder: "Angebotstitel eingeben",
    title: "E2E Beta Angebot",
    status: "Gesendet",
  },
  {
    path: "/#/invoices",
    addLabel: "Rechnung anlegen",
    placeholder: "Rechnungstitel eingeben",
    title: "E2E Beta Rechnung",
    status: "Exportiert",
  },
  {
    path: "/#/calendar",
    addLabel: "Termin anlegen",
    placeholder: "Termin eingeben",
    title: "E2E Beta Termin",
    status: "Erledigt",
  },
  {
    path: "/#/customers",
    addLabel: "Kunde anlegen",
    placeholder: "Kundenname eingeben",
    title: "E2E Beta Kunde",
    status: "Interessent",
  },
  {
    path: "/#/documents",
    addLabel: "Dokument anlegen",
    placeholder: "Dokumentname eingeben",
    title: "E2E Beta Dokument.pdf",
    status: "Geprüft",
  },
];

function isoDateDaysFromNow(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

async function mountPageHeaderProbe(page: Page) {
  // Render the actual shared component with the app's actual CSS, without
  // exposing a test route, expanding the central-workspace boundary or
  // requiring a live account/backend. Resolve React from Vite's observed
  // module responses, not a guessed version-specific dependency URL.
  const [headerResponse, mainResponse] = await Promise.all([
    page.request.get('/src/components/ui/page-patterns.tsx'), page.request.get('/src/main.tsx'),
  ]);
  expect(headerResponse.ok()).toBe(true);
  expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await headerResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('Die beobachteten Vite-Module enthalten keine passenden React-Importpfade.');
  await page.evaluate(async ({ reactUrl, rootUrl }) => {
    const reactModule = await import(reactUrl);
    const rootModule = await import(rootUrl);
    const { createElement: h, Fragment } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { PageHeaderCard } = await import('/src/components/ui/page-patterns.tsx');
    const { Button } = await import('/src/components/ui/button.tsx');
    const host = document.createElement('div');
    host.id = 'page-header-probe';
    host.dataset.clicks = '0';
    host.style.cssText = 'margin:16px;width:calc(100% - 32px);max-width:960px';
    document.getElementById('root')!.style.display = 'none';
    document.body.append(host);
    const clicked = () => { host.dataset.clicks = String(Number(host.dataset.clicks) + 1); };
    createRoot(host).render(h(PageHeaderCard, {
      eyebrow: 'Auftragsbearbeitung',
      title: 'Angebote · BauvorhabenDokumentenzusammenstellungNordbaustelleFreigabe',
      description: 'Angebote prüfen und weiterverarbeiten. Ansprechpartner: projektkoordination.nordbaustelle@beispielunternehmen.test',
      actions: h(Fragment, null,
        h(Button, { type: 'button', onClick: clicked }, 'Ausgewählte Angebote als Auftragsbestätigung weiterverarbeiten'),
        h('div', null, h('button', { type: 'button', className: 'rounded-md border px-4 text-sm', onClick: clicked }, 'ProjektunterlagenfreigabeNordbaustelleWiederherstellungsprüfung')),
        h(Button, { asChild: true, variant: 'outline' }, h('a', { href: '/#/documents' }, 'Dokumente und Anlagen zum Bauvorhaben öffnen')),
        h(Button, { type: 'button', variant: 'outline', disabled: true, onClick: clicked }, 'Noch nicht zur Bearbeitung freigegeben'),
        h(Button, { type: 'button', variant: 'outline', loading: true, loadingText: 'Angebotsunterlagen werden zur Freigabe vorbereitet', onClick: clicked }, 'Vorbereiten'),
        h(Button, { type: 'button', variant: 'ghost', size: 'icon', 'aria-label': 'Ansicht vergrößern', onClick: clicked }, '↗'),
      ),
    }));
  }, { reactUrl, rootUrl });
}

async function mountSelectProbe(page: Page, position: 'popper' | 'item-aligned') {
  const [selectResponse, mainResponse] = await Promise.all([
    page.request.get('/src/components/ui/select.tsx'), page.request.get('/src/main.tsx'),
  ]);
  expect(selectResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await selectResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Auswahlprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, position }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState, Fragment } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } = await import('/src/components/ui/select.tsx');
    const { Dialog } = await import('/src/components/ui/dialog.tsx');
    const { DialogFrame } = await import('/src/components/ui/dialog-frame.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const host = document.createElement('div'); host.id = 'select-probe'; host.dataset.changes = '0';
    const trace: string[] = [];
    const record = (message: string) => { trace.push(message); host.dataset.trace = JSON.stringify(trace.slice(-20)); };
    window.addEventListener('keydown', event => { if (event.key === 'Escape') record(`escape:${(event.target as Element)?.getAttribute?.('role')}:${document.querySelectorAll('[role="listbox"]').length}`); }, true);
    window.addEventListener('bauplan:close-active-dialog', () => record('close-active-dialog'));
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [value, setValue] = useState('');
      return h(DialogManagerProvider, null, h(DialogAccountProvider, { organizationId: 'select-probe-company', userId: 'select-probe-user' },
        h(Dialog, { modal: true, defaultOpen: true, onOpenChange: (next: boolean) => record(`dialog:${next}:${document.querySelectorAll('[role="listbox"]').length}`) }, h(DialogFrame, { modal: true, title: 'Kundenauswahl prüfen', description: 'Isolierte Auswahlprobe ohne Firmendaten oder Serverzugriffe.', width: 'max-w-xl', autosave: false, resizable: false, showFullscreenToggle: false, showMinimizeToggle: false },
          h(Fragment, null,
            h('label', { htmlFor: 'select-probe-customer', className: 'mb-2 block text-sm font-medium' }, 'Kunde aus Firmendaten auswählen'),
            h(Select, { value, onOpenChange: (next: boolean) => record(`select:${next}`), onValueChange: (next: string) => { host.dataset.changes = String(Number(host.dataset.changes) + 1); setValue(next); } },
              h(SelectTrigger, { id: 'select-probe-customer' }, h(SelectValue, { placeholder: 'Aktiven Kunden aus den Firmendaten auswählen…' })),
              h(SelectContent, { position, onEscapeKeyDown: (event: KeyboardEvent) => record(`select-escape:${event.defaultPrevented}`) }, h(SelectGroup, null,
                h(SelectLabel, null, 'Verfügbare Kunden'),
                h(SelectItem, { value: 'short' }, 'K-100 · Beispiel GmbH'),
                h(SelectItem, { value: 'blocked', disabled: true }, 'Nicht freigegebener Kunde'),
                h(SelectItem, { value: 'north' }, 'K-101 · Nordbaustellenkoordination und Projektunterlagenverwaltungsgesellschaft GmbH'),
                ...Array.from({ length: 25 }, (_, index) => h(SelectItem, { key: index, value: `customer-${index}` }, `K-${200 + index} · Projektkunde ${index + 1}`)),
              )),
            ),
            h('output', { 'aria-label': 'Gewählter Kunde', className: 'mt-3 block text-sm' }, value || 'Noch keine Auswahl'),
            h('label', { htmlFor: 'select-probe-disabled', className: 'mb-2 mt-4 block text-sm' }, 'Deaktivierte Auswahl'),
            h(Select, { disabled: true, value: 'locked' }, h(SelectTrigger, { id: 'select-probe-disabled' }, h(SelectValue)), h(SelectContent, null, h(SelectItem, { value: 'locked' }, 'Zurzeit nicht freigegeben'))),
          ),
        )),
      ));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl, position });
}

async function mountPopoverProbe(page: Page, modal: boolean) {
  const [popupResponse, mainResponse] = await Promise.all([
    page.request.get('/src/components/ui/popover.tsx'), page.request.get('/src/main.tsx'),
  ]);
  expect(popupResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await popupResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Popup-Probe fehlen.');
  const mount = () => page.evaluate(async ({ reactUrl, rootUrl, modal }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState, Fragment } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { Popover, PopoverTrigger, PopoverContent } = await import('/src/components/ui/popover.tsx');
    const { Calendar } = await import('/src/components/ui/calendar.tsx');
    const { Button } = await import('/src/components/ui/button.tsx');
    const { Input } = await import('/src/components/ui/input.tsx');
    const { Textarea } = await import('/src/components/ui/textarea.tsx');
    const { Dialog } = await import('/src/components/ui/dialog.tsx');
    const { DialogFrame } = await import('/src/components/ui/dialog-frame.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const host = document.createElement('div'); host.id = 'popover-probe'; host.dataset.applied = '0';
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [open, setOpen] = useState(false), [calendarOpen, setCalendarOpen] = useState(false);
      const [note, setNote] = useState('Unfertige Projektnotiz'), [date, setDate] = useState<Date | undefined>();
      return h(DialogManagerProvider, null, h(DialogAccountProvider, { organizationId: 'popover-probe-company', userId: 'popover-probe-user' },
        h(Dialog, { modal: true, defaultOpen: true }, h(DialogFrame, { modal: true, title: 'Projektangaben prüfen', description: 'Isolierte Popup-Probe ohne Firmendaten oder Serverzugriffe.', width: 'max-w-xl', autosave: false, resizable: false, showFullscreenToggle: false, showMinimizeToggle: false },
          h(Fragment, null,
            h('label', { htmlFor: 'popup-project', className: 'mb-2 block text-sm font-medium' }, 'Projektname'),
            h(Input, { id: 'popup-project', defaultValue: 'Werkhalle Nord' }),
            h('div', { className: 'mt-4 flex flex-wrap gap-2' },
              h(Popover, { modal, open, onOpenChange: setOpen },
                h(PopoverTrigger, { asChild: true }, h(Button, { type: 'button', variant: 'outline' }, 'Projektnotiz bearbeiten')),
                h(PopoverContent, { className: 'w-96', align: 'start', 'aria-labelledby': 'popup-note-title' },
                  h('h2', { id: 'popup-note-title', className: 'mb-3 text-base font-semibold' }, 'Projektnotiz'),
                  h('label', { htmlFor: 'popup-reference', className: 'mb-1 block text-sm font-medium' }, 'Kundenreferenz'),
                  h(Input, { id: 'popup-reference', defaultValue: 'K-100 · Werkhalle Nord' }),
                  h('label', { htmlFor: 'popup-note', className: 'mb-1 mt-3 block text-sm font-medium' }, 'Notiz zum Projekt'),
                  h(Textarea, { id: 'popup-note', value: note, onChange: (event: { target: { value: string } }) => setNote(event.target.value) }),
                  h('p', { className: 'my-3 text-sm text-muted-foreground' }, 'projektkoordination.nordbaustelle@beispielunternehmen.test'),
                  ...Array.from({ length: 8 }, (_, index) => h('p', { key: index, className: 'mb-3 text-sm' }, `Prüfpunkt ${index + 1}: Angaben zur Ausführung und Abstimmung mit der Bauleitung prüfen.`)),
                  h(Button, { type: 'button', className: 'h-auto min-h-11 max-w-full whitespace-normal', onClick: () => { host.dataset.applied = String(Number(host.dataset.applied) + 1); setOpen(false); } }, 'Notiz übernehmen'),
                ),
              ),
              h(Popover, { modal, open: calendarOpen, onOpenChange: setCalendarOpen },
                h(PopoverTrigger, { asChild: true }, h(Button, { type: 'button', variant: 'outline' }, 'Liefertermin auswählen')),
                h(PopoverContent, { className: 'w-auto p-0', align: 'start', 'aria-label': 'Liefertermin' }, h(Calendar, { mode: 'single', defaultMonth: new Date(2026, 9, 1), selected: date, initialFocus: true, onSelect: (next: Date | undefined) => { setDate(next); setCalendarOpen(false); } })),
              ),
            ),
            h('output', { 'aria-label': 'Ausgewählter Liefertermin', className: 'mt-3 block text-sm' }, date ? `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}` : 'Noch kein Termin'),
          ),
        )),
      ));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl, modal });
  try {
    await mount();
  } catch (error) {
    // A cold Vite dependency optimization can reload the development page
    // during first import. Retry only this bootstrap/navigation condition,
    // never a component assertion, runtime failure or interaction.
    if (!(error instanceof Error) || !error.message.includes('Execution context was destroyed')) throw error;
    await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible();
    await mount();
  }
}

async function mountNativeFieldProbe(page: Page) {
  const [inputResponse, mainResponse] = await Promise.all([page.request.get('/src/components/ui/input.tsx'), page.request.get('/src/main.tsx')]);
  expect(inputResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await inputResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Eingabeprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState, Fragment } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { default: QuoteConditionsEditFields } = await import('/src/components/entity/QuoteConditionsEditFields.tsx');
    const { Input } = await import('/src/components/ui/input.tsx');
    const { Textarea } = await import('/src/components/ui/textarea.tsx');
    const { Dialog } = await import('/src/components/ui/dialog.tsx');
    const { DialogFrame } = await import('/src/components/ui/dialog-frame.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const host = document.createElement('div'); host.id = 'native-field-probe';
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [values, setValues] = useState({ quoteValidUntil: '2026-10-20', paymentTermsDays: '14', discountPercent: '2,5' });
      return h(DialogManagerProvider, null, h(DialogAccountProvider, { organizationId: 'native-field-probe-company', userId: 'native-field-probe-user' },
        h(Dialog, { modal: true, defaultOpen: true }, h(DialogFrame, { modal: true, title: 'Belegeingaben prüfen', description: 'Isolierte Eingabeprobe ohne Belegerstellung oder Serverzugriffe.', width: 'max-w-sm', minWidth: 280, autosave: false, resizable: false, showFullscreenToggle: false, showMinimizeToggle: false },
          h(Fragment, null,
            h(QuoteConditionsEditFields, { values, error: '', onChange: (field: string, value: string) => setValues((previous: typeof values) => ({ ...previous, [field]: value })) }),
            h('label', { className: 'mt-4 block space-y-2 text-sm font-medium' }, h('span', null, 'Leistungsdatum'), h(Input, { type: 'date', 'aria-label': 'Leistungsdatum der Probe', defaultValue: '2026-10-20', min: '2026-01-01', max: '2026-12-31', required: true })),
            h('label', { className: 'mt-4 block space-y-2 text-sm font-medium' }, h('span', null, 'Leistungsbeschreibung'), h(Textarea, { 'aria-label': 'Leistungsbeschreibung der Probe', rows: 3, defaultValue: 'Werkstattfertigung nach freigegebener Zeichnung.\nProjektunterlagenfreigabeNordbaustelleWiederherstellungsprüfung' })),
            h('label', { className: 'mt-4 block space-y-2 text-sm font-medium' }, h('span', null, 'Freigegebene Referenz'), h(Input, { 'aria-label': 'Freigegebene Referenz der Probe', readOnly: true, value: 'AB-100 · Unverändert' })),
            h(Input, { className: 'mt-3', 'aria-label': 'Gesperrtes Feld der Probe', disabled: true, defaultValue: 'Nicht bearbeitbar' }),
            h('output', { 'aria-label': 'Angebotswerte der Probe', className: 'mt-3 block break-words text-xs' }, JSON.stringify(values)),
          ),
        )),
      ));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl });
}

async function mountInvoiceDetailProbe(page: Page, wide: boolean) {
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/entity/InvoiceRequiredEditFields.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Rechnungsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, wide }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState, Fragment } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { default: InvoiceRequiredEditFields } = await import('/src/components/entity/InvoiceRequiredEditFields.tsx');
    const { Button } = await import('/src/components/ui/button.tsx');
    const { Dialog } = await import('/src/components/ui/dialog.tsx');
    const { DialogFrame } = await import('/src/components/ui/dialog-frame.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const seed = {
      supplierName: 'Werkstatt Beispiel GmbH', supplierTaxId: 'DE123456789', supplierPhone: '+49 561 12345', supplierStreet: 'Werkstraße 12', supplierPostalCode: '34117', supplierCity: 'Kassel', supplierCountryCode: 'DE', supplierElectronicAddress: 'office@example.test', supplierElectronicAddressScheme: '9930',
      recipientName: 'Projektkunde Beispiel GmbH', recipientStreet: 'Baustellenweg 8', recipientPostalCode: '34225', recipientCity: 'Baunatal', recipientCountryCode: 'DE', recipientElectronicAddress: 'rechnung@example.test', recipientElectronicAddressScheme: '0204', buyerReference: 'BEST-42 / Frau Beispiel',
      invoiceNumber: 'RE-2026-042', issueDate: '2026-10-20', serviceDate: '2026-10-19', dueDate: '2026-11-03', paymentTermsDays: '14', discountPercent: '2,5', discountDays: '7',
      serviceDescription: 'Fertigung nach Zeichnung\nMontage auf der Baustelle', taxRate: '19', reductionNote: 'Vereinbarung laut Auftrag', taxExemptionNote: '', reverseChargeNote: '',
    };
    const host = document.createElement('div'); host.id = 'invoice-detail-probe'; host.dataset.changes = '0'; host.dataset.values = JSON.stringify(seed);
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [values, setValues] = useState(seed), [error, setError] = useState('');
      const change = (field: string, value: string) => {
        host.dataset.changes = String(Number(host.dataset.changes) + 1);
        setValues((previous: typeof seed) => { const next = { ...previous, [field]: value }; host.dataset.values = JSON.stringify(next); return next; });
      };
      return h(DialogManagerProvider, null, h(DialogAccountProvider, { organizationId: 'invoice-detail-probe-company', userId: 'invoice-detail-probe-user' },
        h(Dialog, { modal: true, defaultOpen: true }, h(DialogFrame, { modal: true, title: 'Rechnungsdaten prüfen', description: 'Isolierte Formularprobe ohne Speicherung oder Rechnungsfreigabe.', width: wide ? 'max-w-5xl' : 'max-w-sm', minWidth: 280, autosave: false, resizable: false, showFullscreenToggle: false, showMinimizeToggle: false },
          h(Fragment, null,
            h(InvoiceRequiredEditFields, { values, error, errorId: 'invoice-probe-error', onChange: change }),
            h(Button, { type: 'button', className: 'mt-4 h-auto min-h-11 max-w-full whitespace-normal', onClick: () => setError(error ? '' : 'Bitte Rechnungsdaten prüfen.') }, error ? 'Prüfhinweis ausblenden' : 'Prüfhinweis einblenden'),
          ),
        )),
      ));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl, wide });
}

async function mountCustomerDetailProbe(page: Page, wide: boolean) {
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/entity/CustomerEditFields.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Kundendatenprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, wide }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { default: CustomerEditFields } = await import('/src/components/entity/CustomerEditFields.tsx');
    const { Dialog } = await import('/src/components/ui/dialog.tsx');
    const { DialogFrame } = await import('/src/components/ui/dialog-frame.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const seed = { customerEmail: 'office@example.test', customerPhone: '+49 561 12345', customerStreet: 'Baustellenweg 8', customerPostalCode: '34117', customerCity: 'Kassel', customerCountryCode: 'DE' };
    const host = document.createElement('div'); host.id = 'customer-detail-probe'; host.dataset.changes = '0'; host.dataset.values = JSON.stringify(seed);
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [values, setValues] = useState(seed);
      const change = (field: string, value: string) => {
        host.dataset.changes = String(Number(host.dataset.changes) + 1);
        setValues((previous: typeof seed) => { const next = { ...previous, [field]: value }; host.dataset.values = JSON.stringify(next); return next; });
      };
      return h(DialogManagerProvider, null, h(DialogAccountProvider, { organizationId: 'customer-detail-probe-company', userId: 'customer-detail-probe-user' },
        h(Dialog, { modal: true, defaultOpen: true }, h(DialogFrame, { modal: true, title: 'Kundendaten prüfen', description: 'Isolierte Formularprobe ohne Speicherung von Firmendaten.', width: wide ? 'max-w-5xl' : 'max-w-sm', minWidth: 280, autosave: false, resizable: false, showFullscreenToggle: false, showMinimizeToggle: false },
          h(CustomerEditFields, { values, onChange: change }),
        )),
      ));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl, wide });
}

async function mountBasicEditProbe(page: Page, wide: boolean) {
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/entity/EntityBasicEditFields.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Eintragsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, wide }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { default: EntityBasicEditFields } = await import('/src/components/entity/EntityBasicEditFields.tsx');
    const { Dialog } = await import('/src/components/ui/dialog.tsx');
    const { DialogFrame } = await import('/src/components/ui/dialog-frame.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const seed = { title: 'Stahlgeländer Nord', subtitle: 'Montage nach Zeichnung', amount: '00185,5678', lineItemsText: 'Geländer; 12,5; 185,5678; m\nMontage; 2; 72,50; Std' };
    const host = document.createElement('div'); host.id = 'basic-edit-probe'; host.dataset.changes = '0'; host.dataset.saves = '0'; host.dataset.cancels = '0'; host.dataset.values = JSON.stringify(seed);
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [values, setValues] = useState(seed);
      const change = (field: string, value: string) => {
        host.dataset.changes = String(Number(host.dataset.changes) + 1);
        setValues((previous: typeof seed) => { const next = { ...previous, [field]: value }; host.dataset.values = JSON.stringify(next); return next; });
      };
      return h(DialogManagerProvider, null, h(DialogAccountProvider, { organizationId: 'basic-edit-probe-company', userId: 'basic-edit-probe-user' },
        h(Dialog, { modal: true, defaultOpen: true }, h(DialogFrame, { modal: true, title: 'Eintrag prüfen', description: 'Isolierte Formularprobe ohne Speicherung von Firmendaten.', width: wide ? 'max-w-5xl' : 'max-w-sm', minWidth: 280, autosave: false, resizable: false, showFullscreenToggle: false, showMinimizeToggle: false },
          h('div', { className: 'grid min-w-0 gap-4' }, h(EntityBasicEditFields, { itemTitle: 'Fensterprobe', ...values, amountError: 'Bitte einen gültigen Betrag eingeben.', amountErrorId: 'basic-probe-error', canEditAmount: true, canEditLineItems: true,
            onTitleChange: (value: string) => change('title', value), onSubtitleChange: (value: string) => change('subtitle', value), onAmountChange: (value: string) => change('amount', value), onLineItemsChange: (value: string) => change('lineItemsText', value),
            onSave: () => { host.dataset.saves = String(Number(host.dataset.saves) + 1); }, onCancel: () => { host.dataset.cancels = String(Number(host.dataset.cancels) + 1); },
          })),
        )),
      ));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl, wide });
}

async function mountCalculationInputProbe(page: Page, wide: boolean) {
  const unexpected: string[] = [];
  // This is a component layout probe, not an API integration test. Inject
  // synthetic reads through the existing service interfaces and deny HTTP.
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => {
    const request = route.request(), url = new URL(request.url());
    unexpected.push(`${request.method()} ${url.pathname}${url.search}`); await route.abort();
  });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/quote/CentralCalculationAssistant.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Kalkulationsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, wide }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider } = await import('/src/contexts/AuthContext.tsx');
    const { CentralCalculationAssistant } = await import('/src/components/quote/CentralCalculationAssistant.tsx');
    const { Dialog } = await import('/src/components/ui/dialog.tsx');
    const { DialogFrame } = await import('/src/components/ui/dialog-frame.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'calculation-layout-user', organizationId: 'calculation-layout-company', email: 'layout@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'calculation-layout-probe';
    const reads: string[] = []; host.dataset.reads = '[]'; host.dataset.writes = '0';
    const { quotesApi } = await import('/src/services/api/quotes.api.ts');
    const { procurementApi } = await import('/src/services/api/procurement.api.ts');
    const recordRead = (name: string) => { reads.push(name); host.dataset.reads = JSON.stringify(reads); };
    quotesApi.getCalculationHistory = async () => { recordRead('history'); return { records: [], nextCursor: null, basis: 'accepted-quote-sales-prices' }; };
    procurementApi.getBusinessPartnerOptions = async () => { recordRead('customers'); return [{ id: 'layout-customer', number: 'KT-1', legalName: 'Projektkunde Nord GmbH', displayName: null, email: null, phone: null, paymentTermsDays: null, paymentTermsText: null, addresses: [], contacts: [] }]; };
    quotesApi.create = async () => { host.dataset.writes = String(Number(host.dataset.writes) + 1); throw new Error('Unerwarteter Speicheraufruf in der Layoutprobe'); };
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null,
      h(Dialog, { modal: true, defaultOpen: true }, h(DialogFrame, { modal: true, title: 'Kalkulation prüfen', description: 'Isolierte Eingabeprobe mit synthetischen Daten, ohne zentralen Speicherzugriff.', width: wide ? 'max-w-5xl' : 'max-w-sm', minWidth: 280, autosave: false, resizable: false, showFullscreenToggle: false, showMinimizeToggle: false },
        h(CentralCalculationAssistant),
      )),
    )));
  }, { reactUrl, rootUrl, wide });
  return { unexpected };
}

async function mountConfirmationCreationProbe(page: Page, pendingWrite = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/order-confirmation/CustomerOrderConfirmationDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Bestätigungsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, pendingWrite }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { CustomerOrderConfirmationDialog } = await import('/src/components/order-confirmation/CustomerOrderConfirmationDialog.tsx');
    const { quotesApi } = await import('/src/services/api/quotes.api.ts');
    const { customerOrderConfirmationApi: confirmationApi } = await import('/src/services/api/customerOrderConfirmationApi.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'confirmation-probe-user', organizationId: 'confirmation-probe-company', email: 'confirmation@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'confirmation-creation-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.invoiceWrites = '0'; host.dataset.reads = '[]';
    const reads: string[] = [], requests: unknown[] = [];
    const recordRead = (name: string) => { reads.push(name); host.dataset.reads = JSON.stringify(reads); };
    // Actual form and safety components, synthetic service answers only; no central acceptance test.
    quotesApi.getById = async () => { recordRead('quote'); return { id: 'quote-probe', number: 'ANG-PROBE', customerId: 'customer-probe', customerName: 'Projektkunde Nord GmbH', projectName: 'Montage Tor 3', status: 'accepted', amount: 1234.56, updatedAt: '2026-10-22T10:00:00.000Z', positions: [] } as Awaited<ReturnType<typeof quotesApi.getById>>; };
    confirmationApi.list = async () => { recordRead('confirmations'); return []; };
    let acknowledge: (() => void) | undefined;
    confirmationApi.create = async input => {
      requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length);
      if (!pendingWrite) throw new Error('Unerwarteter Schreibaufruf in der Schließprobe');
      return new Promise(resolve => { acknowledge = () => resolve({ id: 'ab-probe', quoteId: 'quote-probe', number: 'AB-PROBE-1', status: 'DRAFT', version: 1 } as Awaited<ReturnType<typeof confirmationApi.create>>); });
    };
    confirmationApi.invoice = async () => { host.dataset.invoiceWrites = String(Number(host.dataset.invoiceWrites) + 1); throw new Error('Kein Rechnungsaufruf in der Schließprobe'); };
    host.addEventListener('confirmation-probe-acknowledge', () => acknowledge?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [open, setOpen] = useState(true);
      return h(AuthProvider, null, h(DialogManagerProvider, null, h(CustomerOrderConfirmationDialog, { open, quoteId: 'quote-probe', onClose: () => { host.dataset.closed = '1'; setOpen(false); } })));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl, pendingWrite });
  return { unexpected };
}

async function mountQuoteRecoveryProbe(page: Page, pendingSave = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/quote/QuoteDraftEditDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Angebots-Zwischenentwurfsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, pendingSave }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState, Fragment } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { QuoteDraftEditDialog } = await import('/src/components/quote/QuoteDraftEditDialog.tsx');
    const { quotesApi } = await import('/src/services/api/quotes.api.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'quote-recovery-user', organizationId: 'quote-recovery-company', email: 'recovery@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'quote-recovery-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.saved = '0'; host.dataset.reads = '0';
    let central = { id: 'quote-recovery', number: 'ANG-RECOVERY', customerId: 'customer-recovery', customerName: 'Projektkunde Nord GmbH', projectName: 'Zentral gespeicherte Halle', amount: 200, status: 'draft', date: '2026-10-23', validUntil: '2026-12-31', editable: true, createdAt: '2026-10-23T08:00:00.000Z', updatedAt: '2026-10-23T08:00:00.000Z', positions: [{ id: 'position-original', title: 'Stahlgeländer', description: 'Montage nach freigegebener Zeichnung', quantity: 2, unit: 'm', unitPrice: 100, total: 200, category: 'Stahl' }] } as Awaited<ReturnType<typeof quotesApi.getById>>;
    const requests: unknown[] = [];
    // Synthetic service answers around the real editor/recovery/account components only.
    quotesApi.getById = async id => { if (id !== central.id) throw new Error('Unerwarteter Angebotsbezug'); host.dataset.reads = String(Number(host.dataset.reads) + 1); return central; };
    let acknowledge: (() => void) | undefined;
    quotesApi.update = async (id, input) => {
      requests.push({ id, input }); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length);
      if (!pendingSave) throw new Error('Kein Speichern in der Zwischenentwurfs-Leseprobe');
      return new Promise(resolve => { acknowledge = () => { const positions = input.positions ?? central.positions; central = { ...central, projectName: input.projectName ?? central.projectName, validUntil: input.validUntil ?? '', positions: positions as typeof central.positions, amount: positions.reduce((sum, row) => sum + row.total, 0), documentAdjustment: input.documentAdjustment ?? null, updatedAt: '2026-10-23T10:00:00.000Z' }; resolve(central); }; });
    };
    host.addEventListener('quote-recovery-stale', () => { central = { ...central, projectName: 'Neuer zentral gespeicherter Stand', updatedAt: '2026-10-23T09:00:00.000Z' }; });
    host.addEventListener('quote-recovery-acknowledge', () => acknowledge?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [open, setOpen] = useState(true);
      return h(AuthProvider, null, h(DialogManagerProvider, null, h(Fragment, null,
        h('button', { type: 'button', onClick: () => setOpen(true) }, 'Angebotsentwurf erneut öffnen'),
        h(QuoteDraftEditDialog, { open, quoteId: 'quote-recovery', onOpenChange: (next: boolean) => { if (!next) host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(next); }, onSaved: () => { host.dataset.saved = String(Number(host.dataset.saved) + 1); } }),
      )));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl, pendingSave });
  return { unexpected };
}

async function leaveQuoteRecovery(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'ANG-RECOVERY – Entwurf bearbeiten', exact: true });
  await dialog.getByRole('textbox', { name: 'Bauvorhaben', exact: true }).fill('Nicht verlieren: Baustelle Nord');
  await dialog.getByRole('textbox', { name: 'Basispreis 1', exact: true }).fill('125,5678');
  await dialog.getByText('Preisanpassung Position 1 · Keine', { exact: true }).click();
  await dialog.getByRole('combobox', { name: 'Preisanpassung 1', exact: true }).selectOption('discount');
  await dialog.getByRole('textbox', { name: 'Prozent 1', exact: true }).fill('12,50');
  page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); });
  await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).not.toBeVisible();
  return page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)));
}

async function mountRevisionRecoveryProbe(page: Page, mode: 'draft' | 'uncertain' | 'existing' = 'draft') {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/quote/QuoteRevisionDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Revisions-Wiederherstellungsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState, Fragment } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { QuoteRevisionDialog } = await import('/src/components/quote/QuoteRevisionDialog.tsx');
    const { quotesApi } = await import('/src/services/api/quotes.api.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'revision-recovery-user', organizationId: 'revision-recovery-company', email: 'revision@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'revision-recovery-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.created = '0'; host.dataset.reads = '0';
    const original = { id: 'revision-source', number: 'ANG-REV-ORIGINAL', customerId: 'customer-revision', customerName: 'Projektkunde Nord GmbH', projectName: 'Stahlgeländer Nord', amount: 200, status: 'sent', date: '2026-10-23', validUntil: '2026-12-31', editable: false, revisable: true, createdAt: '2026-10-23T08:00:00.000Z', updatedAt: '2026-10-23T08:00:00.000Z', positions: [{ id: 'original-position', description: 'Montage', quantity: 2, unit: 'm', unitPrice: 100, total: 200 }] } as Awaited<ReturnType<typeof quotesApi.getById>>;
    let central = original;
    const requests: unknown[] = []; let acknowledge: (() => void) | undefined;
    // Real recovery/guard components; responses and missing acknowledgement are controlled test doubles.
    quotesApi.getById = async id => { if (id !== original.id) throw new Error('Unerwarteter Revisionsbezug'); host.dataset.reads = String(Number(host.dataset.reads) + 1); return central; };
    quotesApi.createRevision = async (id, input) => {
      requests.push({ id, input }); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length);
      if (mode === 'draft') throw new Error('Kein Schreiben in der Revisions-Leseprobe');
      if (requests.length === 1) throw new Error('Kontrolliert fehlende Erstellungsbestätigung');
      if (mode !== 'uncertain' || requests.length !== 2) throw new Error('Unerwartete weitere Erstellung');
      return new Promise(resolve => { acknowledge = () => resolve({ ...original, id: 'revision-created', number: 'ANG-REV-2', status: 'draft', editable: true, revisable: false, updatedAt: '2026-10-23T10:00:00.000Z', previousRevision: { sourceQuoteId: original.id, sourceNumber: original.number, sourceVersion: original.updatedAt, reason: input.reason, createdAt: '2026-10-23T10:00:00.000Z' } }); });
    };
    host.addEventListener('revision-recovery-acknowledge', () => acknowledge?.());
    host.addEventListener('revision-recovery-stale', () => { central = { ...original, updatedAt: '2026-10-23T09:00:00.000Z' }; });
    host.addEventListener('revision-recovery-existing', () => { central = { ...original, revisable: false, nextRevision: { targetQuoteId: 'revision-existing', targetNumber: 'ANG-REV-EXISTING' } }; });
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Probe() {
      const [open, setOpen] = useState(true);
      return h(AuthProvider, null, h(DialogManagerProvider, null, h(Fragment, null,
        h('button', { type: 'button', onClick: () => setOpen(true) }, 'Revision erneut öffnen'),
        h(QuoteRevisionDialog, { open, quoteId: original.id, onOpenChange: (next: boolean) => { if (!next) host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(next); }, onCreated: (id: string) => { host.dataset.created = String(Number(host.dataset.created) + 1); host.dataset.target = id; } }),
      )));
    }
    createRoot(host).render(h(Probe));
  }, { reactUrl, rootUrl, mode });
  return { unexpected };
}

async function leaveRevisionRecovery(page: Page, submitted = false) {
  const dialog = page.getByRole('dialog', { name: 'Neue Angebotsrevision', exact: true });
  await dialog.getByRole('textbox', { name: 'Änderungsgrund', exact: true }).fill('Kundenwunsch: Geländer verlängern');
  if (submitted) { await dialog.getByRole('button', { name: 'Revision anlegen', exact: true }).click(); await expect(dialog.getByRole('alert')).toContainText('Die Erstellung wurde nicht bestätigt'); }
  page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); });
  await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).not.toBeVisible();
  return page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)));
}

async function mountInboxConversionProbe(page: Page, review: 'evidence' | 'allocation' = 'evidence', response: 'network' | 'version_conflict' | 'document_inbox_already_linked' | 'success' = 'network', canWrite = true) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/DocumentInboxExtractionDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Eingangsrechnungs-Übernahmeprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, review, response, canWrite }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule;
    const { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: DocumentInboxExtractionDialog } = await import('/src/components/operations/DocumentInboxExtractionDialog.tsx');
    const { procurementApi } = await import('/src/services/api/procurement.api.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'inbox-review-user', organizationId: 'inbox-review-company', email: 'inbox@example.test', role: canWrite ? 'ADMIN' : 'USER', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'inbox-conversion-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.created = '0'; host.dataset.reads = '[]';
    const data = { id: 'inbox-review', fileName: 'Stahlbauteile-Nord.pdf', status: 'REVIEW_REQUIRED', extractionScore: 0.99, eInvoiceValidation: null, extraction: { format: 'PDF_TEXT', invoiceNumber: 'RE-NORD-123', invoiceDate: '2026-10-23', dueDate: '2026-11-23', supplierName: 'Stahlpartner Nord GmbH', currency: 'EUR', netAmount: review === 'allocation' ? 120 : 100, taxRate: review === 'evidence' ? 0 : 19, taxAmount: review === 'evidence' ? 0 : 22.8, grossAmount: review === 'evidence' ? 100 : 142.8, orderReferences: review === 'allocation' ? ['BE-NORD', 'BE-SUED'] : ['BE-NORD'], missingFields: [], confidence: 0.99, positions: [{ lineNumber: 1, description: 'Stahlbauteile · Bauvorhaben Nord', quantity: 2, unit: 'Stk', unitPrice: 50, netAmount: 100 }] } } as Awaited<ReturnType<typeof procurementApi.getDocumentInboxExtraction>>;
    const proposal = { decision: 'LIKELY_MATCH', recommendedOrderId: 'order-nord', recommendedOrderNumber: 'BE-NORD', score: 100, documentChecks: review === 'evidence' ? [{ code: 'ZERO_TAX_REVIEW', severity: 'REVIEW_REQUIRED', message: 'Steuerfall manuell prüfen' }] : [], orderAllocations: [], ancillaryCostSuggestions: [], candidates: [{ orderId: 'order-nord', orderNumber: 'BE-NORD', orderVersion: 7, supplierName: 'Stahlpartner Nord GmbH', projectId: 'project-nord', score: 100, reasons: ['Bestellreferenz erkannt'], deliveryNoteNumbers: ['LS-NORD-123'] }], lineComparisons: [{ invoiceLineNumber: 1, description: 'Stahlbauteile', status: 'MATCHED', reason: 'Menge und Preis plausibel', orderId: 'order-nord', orderLineId: 'line-nord', orderNumber: 'BE-NORD', availableQuantity: 2, invoiceQuantity: 2 }] } as Awaited<ReturnType<typeof procurementApi.getDocumentInboxMatchProposal>>;
    if (review === 'allocation') {
      data.extraction.positions.push({ lineNumber: 2, description: 'Rüstkosten Beschichtung', quantity: 1, unitPrice: 20, netAmount: 20 });
      proposal.decision = 'LIKELY_MULTI_MATCH'; proposal.candidates.push({ ...proposal.candidates[0], orderId: 'order-sued', orderNumber: 'BE-SUED', orderVersion: 9, projectId: 'project-sued', deliveryNoteNumbers: ['LS-SUED-456'] });
      proposal.lineComparisons.push({ invoiceLineNumber: 2, description: 'Rüstkosten Beschichtung', status: 'UNASSIGNED', reason: 'Verteilung erforderlich' });
      proposal.documentChecks.push({ code: 'ANCILLARY_COST_ALLOCATION_REQUIRED', severity: 'REVIEW_REQUIRED', message: 'Nebenkosten bewusst zuordnen' });
      proposal.orderAllocations = [{ orderId: 'order-nord', orderNumber: 'BE-NORD', allocatedNetAmount: 110, lineCount: 1 }, { orderId: 'order-sued', orderNumber: 'BE-SUED', allocatedNetAmount: 10, lineCount: 0 }];
      proposal.ancillaryCostSuggestions = [{ invoiceLineNumber: 2, description: 'Gemeinsame Rüstkosten', costType: 'SETUP', netAmount: 20, recommendedMethod: 'EQUAL_ORDERS', options: [{ method: 'EQUAL_ORDERS', allocations: [{ orderId: 'order-nord', orderNumber: 'BE-NORD', projectId: 'project-nord', baseNetAmount: 100, allocatedNetAmount: 10, sharePercent: 50 }, { orderId: 'order-sued', orderNumber: 'BE-SUED', projectId: 'project-sued', baseNetAmount: 100, allocatedNetAmount: 10, sharePercent: 50 }] }, { method: 'DIRECT', allocations: [{ orderId: 'order-nord', orderNumber: 'BE-NORD', projectId: 'project-nord', baseNetAmount: 100, allocatedNetAmount: 20, sharePercent: 100 }] }] }];
    }
    const reads: string[] = [], requests: unknown[] = []; const record = (name: string) => { reads.push(name); host.dataset.reads = JSON.stringify(reads); };
    // The real review form, with synthetic read/convert responses only; no actual upload or booking.
    procurementApi.getDocumentInboxExtraction = async id => { if (id !== data.id) throw new Error('Unerwarteter Dokumentbezug'); record('extraction'); return data; };
    procurementApi.getDocumentInboxMatchProposal = async id => { if (id !== data.id) throw new Error('Unerwarteter Abgleichbezug'); record('proposal'); return proposal; };
    let acknowledge: (() => void) | undefined;
    procurementApi.convertDocumentInboxToSupplierInvoice = async (id, input) => {
      requests.push({ id, input }); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length);
      if (response === 'network') throw new Error('Kontrolliert unbestätigte Übernahme');
      if (response !== 'success') throw { details: { error: response } };
      return new Promise(resolve => { acknowledge = () => resolve({ id: 'invoice-created', number: 'ER-PROBE', invoiceNumber: data.extraction.invoiceNumber, status: 'PENDING_REVIEW', version: 1 } as Awaited<ReturnType<typeof procurementApi.convertDocumentInboxToSupplierInvoice>>); });
    };
    host.addEventListener('inbox-conversion-acknowledge', () => acknowledge?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() {
      const { isAuthenticated } = useAuth();
      const [open, setOpen] = useState(true);
      return isAuthenticated && open ? h(DocumentInboxExtractionDialog, { itemId: data.id, label: data.fileName, canWrite, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); }, onCreated: () => { host.dataset.created = String(Number(host.dataset.created) + 1); } }) : null;
    }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, review, response, canWrite });
  return { unexpected };
}

async function mountOrderImportProbe(page: Page, kind: 'order' | 'confirmation', response: 'network' | 'success' | 'refresh_error' = 'network', canWrite = true, longLabels = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/OrderDocumentReviewDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Bestellbelegprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, kind, response, canWrite, longLabels }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: OrderDocumentReviewDialog } = await import('/src/components/operations/OrderDocumentReviewDialog.tsx');
    const { procurementApi } = await import('/src/services/api/procurement.api.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'order-review-user', organizationId: 'order-review-company', email: 'order-review@example.test', role: canWrite ? 'ADMIN' : 'USER', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'order-import-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.refreshed = '0'; host.dataset.reads = '[]';
    const review = { itemId: 'order-document', sha256: 'a'.repeat(64), extractionHash: 'b'.repeat(64), bookingEnabled: true, schemaReady: true,
      extraction: { schemaVersion: 1, kind: kind === 'order' ? 'PURCHASE_ORDER' : 'SUPPLIER_ORDER_CONFIRMATION', format: 'PDF_TEXT', documentNumber: kind === 'order' ? 'BE-NORD-123' : 'AB-NORD-123', documentDate: '2026-10-23', supplierName: 'Stahlpartner Nord GmbH', orderReferences: ['BE-NORD-123'], expectedDate: '2026-11-15', currency: 'EUR', netAmount: 200, confidence: 1, positions: [{ lineNumber: 1, description: 'Stahlbauteile · Werkhalle Nord', quantity: 10, unit: 'Stk.', unitPrice: 20, netAmount: 200 }], reviewReasons: [] },
      proposal: kind === 'order' ? null : { decision: 'READY_FOR_CONFIRMATION', orderId: 'order-nord', orderNumber: 'BE-NORD-123', expectedOrderVersion: 7, dispatchId: 'dispatch-nord', dispatchOrderVersion: 4, status: 'CONFIRMED', reasons: [], deviations: [], lines: [{ lineNumber: 1, description: 'Stahlbauteile · Werkhalle Nord', quantity: 10, unit: 'Stk.', unitPrice: 20, netAmount: 200, orderLineId: 'line-nord', orderedQuantity: 10, orderedUnitPrice: 20, confirmedExpectedDate: '2026-11-15', deviations: [] }] }
    } as Awaited<ReturnType<typeof procurementApi.getOrderDocumentReview>>;
    const reads: string[] = [], requests: unknown[] = []; const record = (name: string) => { reads.push(name); host.dataset.reads = JSON.stringify(reads); };
    procurementApi.getOrderDocumentReview = async id => { if (id !== review.itemId) throw new Error('Unerwarteter Beleg'); record('review'); return review; };
    procurementApi.getOrderOptions = async () => { record('options'); return { suppliers: [{ id: 'supplier-nord', name: 'Stahlpartner Nord GmbH', code: 'L-NORD' }], inventoryItems: [{ id: 'item-nord', name: 'Stahlbauteile · Werkhalle Nord', sku: 'ST-NORD', unit: 'Stk.', unitPrice: '999' }], projects: [{ id: 'project-nord', number: 'P-NORD', name: longLabels ? 'Werkhalle Nord · Erweiterung\nMontageabschnitt-ohne-Trennzeichen-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'Werkhalle Nord · Erweiterung und Montage der Stahlkonstruktion', deliveryAddress: longLabels ? 'Baustellenweg 12\nTor 3 · Annahme Werkhalle Nord\n34117 Kassel' : 'Baustellenweg 12, 34117 Kassel' }] }; };
    let acknowledge: (() => void) | undefined;
    const write = (input: unknown) => {
      requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length);
      if (response === 'network') return Promise.reject(new Error('Kontrolliert unbestätigte Übernahme'));
      return new Promise(resolve => { acknowledge = () => resolve({}); });
    };
    // Controlled service responses, never a real import, approval, dispatch or receipt.
    procurementApi.createOrder = async input => await write({ kind: 'order', input }) as Awaited<ReturnType<typeof procurementApi.createOrder>>;
    procurementApi.importSupplierConfirmation = async (id, input) => await write({ kind: 'confirmation', id, input }) as Awaited<ReturnType<typeof procurementApi.importSupplierConfirmation>>;
    host.addEventListener('order-import-acknowledge', () => acknowledge?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() {
      const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true);
      return isAuthenticated && open ? h(OrderDocumentReviewDialog, { itemId: review.itemId, fileName: 'Bestellbeleg-Nord.pdf', canWrite,
        onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); },
        onBooked: async () => { host.dataset.refreshed = String(Number(host.dataset.refreshed) + 1); if (response === 'refresh_error') throw new Error('Kontrollierter Aktualisierungsfehler'); } }) : null;
    }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, kind, response, canWrite, longLabels });
  return { unexpected };
}

async function mountDeliveryReceiptProbe(page: Page, mode: 'single' | 'multi', response: 'network' | 'refresh_error' = 'network', canWrite = true, longLabels = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/DeliveryNoteReviewDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Wareneingangsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode, response, canWrite, longLabels }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: DeliveryNoteReviewDialog } = await import('/src/components/operations/DeliveryNoteReviewDialog.tsx');
    const { procurementApi } = await import('/src/services/api/procurement.api.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'receipt-review-user', organizationId: 'receipt-review-company', email: 'receipt@example.test', role: canWrite ? 'ADMIN' : 'USER', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'delivery-receipt-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.refreshed = '0'; host.dataset.reads = '[]';
    const indexes = mode === 'multi' ? [1, 2] : [1];
    const review = { itemId: 'delivery-document', sha256: 'a'.repeat(64), extractionHash: 'b'.repeat(64), bookingEnabled: true, multiOrderBookingEnabled: mode === 'multi',
      extraction: { deliveryNoteNumber: 'LS-NORD-123', deliveryDate: '2026-10-23', supplierName: 'Stahlpartner Nord GmbH', orderReferences: indexes.map(id => `BE-NORD-${id}`), positions: indexes.map(id => ({ lineNumber: id, description: `Stahlprofil ${id} · Werkhalle Nord`, deliveredQuantity: 1.5, unit: 'Stk.' })) },
      proposal: mode === 'single' ? { decision: 'READY_FOR_CONFIRMATION', orderId: 'order-1', expectedOrderVersion: 7, reasons: [], lines: [{ deliveryLineNumber: 1, orderLineId: 'line-1', deliveredQuantity: 1.5, remainingQuantity: 2.5, issues: [] }] } : { decision: 'REVIEW_REQUIRED', orderId: null, expectedOrderVersion: null, reasons: ['MULTIPLE_ORDERS_REQUIRE_ALLOCATION'], lines: [] },
      allocationCandidates: indexes.map(id => ({ orderId: `order-${id}`, number: `BE-NORD-${id}`, version: id === 1 ? 7 : 9, supplierName: 'Stahlpartner Nord GmbH', lines: [{ orderLineId: `line-${id}`, description: longLabels ? `Stahlprofil ${id} · Werkhalle Nord\nMontageabschnitt-ohne-Trennzeichen-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ` : `Stahlprofil ${id} · Werkhalle Nord`, unit: 'Stk.', openQuantity: longLabels ? 4.125 : 4 }] })),
      multiOrderProposal: mode === 'multi' ? { decision: 'READY_FOR_CONFIRMATION', reasons: [], expectedOrderVersions: [{ orderId: 'order-1', version: 7 }, { orderId: 'order-2', version: 9 }], lines: indexes.map(id => ({ deliveryLineNumber: id, orderId: `order-${id}`, orderNumber: `BE-NORD-${id}`, orderLineId: `line-${id}`, deliveredQuantity: 1.5, remainingQuantity: longLabels ? 2.625 : 2.5, issues: [] })) } : null
    } as Awaited<ReturnType<typeof procurementApi.getDeliveryNoteReview>>;
    const reads: string[] = [], requests: unknown[] = []; const record = (name: string) => { reads.push(name); host.dataset.reads = JSON.stringify(reads); };
    procurementApi.getDeliveryNoteReview = async id => { if (id !== review.itemId) throw new Error('Unerwarteter Lieferschein'); record('review'); return review; };
    procurementApi.reviewDeliveryNoteAllocation = async (id, input) => { if (id !== review.itemId) throw new Error('Unerwartete Zuordnung'); record('allocation'); host.dataset.checkedRequest = JSON.stringify(input); return review; };
    let acknowledge: (() => void) | undefined;
    const write = (input: unknown) => { requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (response === 'network') return Promise.reject(new Error('Kontrolliert unbestätigter Wareneingang')); return new Promise(resolve => { acknowledge = () => resolve({}); }); };
    // Real form; synthetic services only. No actual upload, allocation or receipt is booked.
    procurementApi.bookDeliveryNoteReceipt = async (id, input) => await write({ mode: 'single', id, input }) as Awaited<ReturnType<typeof procurementApi.bookDeliveryNoteReceipt>>;
    procurementApi.bookDeliveryNoteBatch = async (id, input) => await write({ mode: 'multi', id, input }) as Awaited<ReturnType<typeof procurementApi.bookDeliveryNoteBatch>>;
    host.addEventListener('delivery-receipt-acknowledge', () => acknowledge?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() {
      const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true);
      return isAuthenticated && open ? h(DeliveryNoteReviewDialog, { itemId: review.itemId, label: 'Lieferschein-Nord.pdf', canWrite,
        onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); },
        onBooked: async () => { host.dataset.refreshed = String(Number(host.dataset.refreshed) + 1); if (response === 'refresh_error') throw new Error('Kontrollierter Aktualisierungsfehler'); } }) : null;
    }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, mode, response, canWrite, longLabels });
  return { unexpected };
}

async function mountCompactInvoiceReviewProbe(page: Page) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerInvoiceReviewDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1];
  const rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der kompakten Abgleichprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const { default: ServerInvoiceReviewDialog } = await import('/src/components/operations/ServerInvoiceReviewDialog.tsx');
    const { procurementApi } = await import('/src/services/api/procurement.api.ts');
    const host = document.createElement('div'); host.id = 'compact-invoice-review-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.reads = '0';
    // Synthetic read-only comparison. No actual invoice, release, payment or status mutation.
    procurementApi.getInvoiceReview = async id => { if (id !== 'invoice-review') throw new Error('Unerwartete Rechnung'); host.dataset.reads = String(Number(host.dataset.reads) + 1); return {
      invoiceId: id, invoiceNumber: 'ER-NORD-123', invoiceVersion: 3, invoiceStatus: 'PENDING_REVIEW', savedMatchStatus: 'MATCHED', currentMatchStatus: 'MATCHED',
      invoiceCurrency: 'EUR', invoiceNetAmount: '100', orderId: 'order-nord', orderNumber: 'BE-NORD', orderVersion: 7, orderCurrency: 'EUR', checkedAt: '2026-10-23T10:00:00.000Z', priceTolerancePercent: 2, warnings: [],
      financialConsistency: { lineNetAmount: 100, ancillaryNetAmount: 0, allocatedNetAmount: 100, invoiceNetAmount: 100, totalsMatch: true },
      lines: [{ id: 'line-nord', purchaseOrderLineId: 'order-line-nord', description: 'Stahlbauteile · Werkhalle Nord', unit: 'C62', orderedQuantity: 4, receivedQuantity: 2, otherInvoicedQuantity: 0, availableQuantity: 2, invoiceQuantity: 2, orderUnitPrice: 50, invoiceUnitPrice: 50, priceDeviationPercent: 0, exceedsReceivedQuantity: false, priceOutsideTolerance: false, currentMatchStatus: 'MATCHED' }]
    }; };
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const [open, setOpen] = useState(true); return open ? h(ServerInvoiceReviewDialog, { invoiceId: 'invoice-review', onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(DialogManagerProvider, null, h(DialogAccountProvider, { organizationId: 'compact-review-company', userId: 'compact-review-user' }, h(Review))));
  }, { reactUrl, rootUrl });
  return { unexpected };
}

async function mountManualReceiptProbe(page: Page, response: 'network' | 'success' = 'network', noOpenLines = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerGoodsReceiptDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der manuellen Wareneingangsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, response, noOpenLines }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerGoodsReceiptDialog } = await import('/src/components/operations/ServerGoodsReceiptDialog.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'manual-receipt-user', organizationId: 'manual-receipt-company', email: 'manual-receipt@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'manual-receipt-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]';
    const order = { id: 'manual-order', number: 'BE-MANUELL-123', supplierId: 'supplier-nord', projectId: null, status: 'PARTIALLY_RECEIVED', expectedDate: null, totalAmount: '300', currency: 'EUR', version: 7, updatedAt: '2026-10-25T08:00:00.000Z',
      lines: Array.from({ length: 6 }, (_, index) => ({ id: `manual-line-${index + 1}`, inventoryItemId: `item-${index + 1}`, quantity: index === 0 ? '10' : '5', receivedQuantity: noOpenLines ? (index === 0 ? '10' : '5') : (index === 0 ? '4' : '0'), unitPrice: '5', totalPrice: '50', inventoryItem: { id: `item-${index + 1}`, name: index === 0 ? 'Träger · Montageabschnitt-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ' : `Platte ${index + 1} · Werkhalle Nord`, unit: 'm' } }))
    };
    const requests: unknown[] = []; let acknowledge: (() => void) | undefined;
    // Real form with an isolated callback only. No actual receipt is recorded.
    const save = async (input: unknown) => { requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (response === 'network') throw new Error('Kontrolliert unbestätigte Buchung'); await new Promise<void>(resolve => { acknowledge = resolve; }); };
    host.addEventListener('manual-receipt-acknowledge', () => acknowledge?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(ServerGoodsReceiptDialog, { order, onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, response, noOpenLines });
  return { unexpected };
}

async function mountSupplierInvoiceEntryProbe(page: Page, scanMode: 'success' | 'pending' | 'error' = 'success', writeMode: 'network' | 'success' = 'network') {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [fieldResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerSupplierInvoiceDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(fieldResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await fieldResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der manuellen Eingangsrechnungsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, scanMode, writeMode }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerSupplierInvoiceDialog } = await import('/src/components/operations/ServerSupplierInvoiceDialog.tsx');
    const { default: InvoiceOcrService } = await import('/src/services/invoiceOcrService.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'supplier-entry-user', organizationId: 'supplier-entry-company', email: 'supplier-entry@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'supplier-invoice-entry-probe'; host.dataset.writes = '0'; host.dataset.scans = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]'; host.dataset.scanFiles = '[]';
    const order = { id: 'supplier-order', number: 'BE-ER-123', supplierId: 'supplier-nord', projectId: null, status: 'PARTIALLY_RECEIVED', expectedDate: null, totalAmount: '100', currency: 'EUR', version: 7, updatedAt: '2026-10-25T08:00:00.000Z', lines: [
      { id: 'invoice-line-1', inventoryItemId: 'item-1', quantity: '10', receivedQuantity: '4', unitPrice: '5', totalPrice: '50', inventoryItem: { id: 'item-1', name: 'Träger · Montageabschnitt-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', unit: 'm' } },
      { id: 'invoice-line-2', inventoryItemId: 'item-2', quantity: '5', receivedQuantity: '0', unitPrice: '10', totalPrice: '50', inventoryItem: { id: 'item-2', name: 'Platten · Werkhalle Nord', unit: 'Stk.' } },
    ] };
    const extracted = { success: true, processingTime: 1, data: { invoiceNumber: 'RE-AUSGELESEN', invoiceDate: '2026-10-25', dueDate: '2026-11-08', confidence: 0.98, extractedText: 'Synthetische Auswertung', processingDate: '2026-10-25T08:00:00Z', positions: [{ description: 'Träger', quantity: 1.25, unitPrice: 6.1234, total: 7.65425 }, { description: 'Platten', quantity: 2, unitPrice: 11.1111, total: 22.2222 }] } };
    const scanned: string[] = [], requests: unknown[] = []; let finishScan: (() => void) | undefined, finishSave: (() => void) | undefined;
    // Controlled extraction result, not a real parser/OCR/validation acceptance test.
    InvoiceOcrService.getInstance().processInvoicePdf = async original => { scanned.push(original.name); host.dataset.scanFiles = JSON.stringify(scanned); host.dataset.scans = String(scanned.length); if (scanMode === 'error') return { success: false, processingTime: 1, error: 'Kontrolliertes Auslesen nicht möglich' }; if (scanMode === 'pending') await new Promise<void>(resolve => { finishScan = resolve; }); return extracted; };
    const save = async (input: unknown, original: File) => { requests.push({ input, original: { name: original.name, type: original.type, size: original.size, contents: await original.text() } }); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (writeMode === 'network') throw new Error('Kontrolliert unbestätigte Rechnungserfassung'); await new Promise<void>(resolve => { finishSave = resolve; }); };
    host.addEventListener('supplier-entry-scan-acknowledge', () => finishScan?.()); host.addEventListener('supplier-entry-save-acknowledge', () => finishSave?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(ServerSupplierInvoiceDialog, { order, invoices: [], onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, scanMode, writeMode });
  return { unexpected };
}

async function mountSupplierConfirmationProbe(page: Page, mode: 'pending' | 'network' = 'network', noDispatch = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerOrderConfirmationDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Lieferantenbestaetigungsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode, noDispatch }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerOrderConfirmationDialog } = await import('/src/components/operations/ServerOrderConfirmationDialog.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'supplier-confirmation-user', organizationId: 'supplier-confirmation-company', email: 'supplier-confirmation@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'supplier-confirmation-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]';
    const dispatch = { id: 'dispatch-1', orderVersion: 7, status: 'SENT' as const, channel: 'EMAIL' as const, recipient: 'bestellung-werkhalle-nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@example.test', note: null, snapshotHash: 'synthetic', sentAt: '2026-10-26T08:00:00.000Z', createdAt: '2026-10-26T07:00:00.000Z', sentBy: 'user-1', confirmations: [] };
    const order = { id: 'confirmation-order', number: 'BE-LIEFERANT-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', supplierId: 'supplier-nord', projectId: null, status: 'ORDERED' as const, expectedDate: '2026-11-10', totalAmount: '100', currency: 'EUR', version: 7, updatedAt: '2026-10-26T08:00:00.000Z', lines: [], dispatches: noDispatch ? [] : [dispatch, { ...dispatch, id: 'dispatch-2', orderVersion: 6, status: 'RECORDED' as const, recipient: 'zweite-revision@example.test' }, { ...dispatch, id: 'dispatch-queued', status: 'QUEUED' as const }] };
    const requests: unknown[] = []; let finish: (() => void) | undefined;
    // Isolated callback: no real supplier confirmation is recorded or sent.
    const save = async (dispatchId: string, input: unknown) => { requests.push({ dispatchId, input }); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (mode === 'network') throw new Error('Kontrolliert unbestaetigte Erfassung'); await new Promise<void>(resolve => { finish = resolve; }); };
    host.addEventListener('supplier-confirmation-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(ServerOrderConfirmationDialog, { order, onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, mode, noDispatch });
  return { unexpected };
}

async function mountOrderDateProbe(page: Page, mode: 'pending' | 'network' = 'network', noOriginalDate = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerOrderExpectedDateDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Lieferterminprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode, noOriginalDate }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerOrderExpectedDateDialog } = await import('/src/components/operations/ServerOrderExpectedDateDialog.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'order-date-user', organizationId: 'order-date-company', email: 'order-date@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'order-date-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]';
    const order = { id: 'order-date-1', number: 'BE-TERMIN-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', version: 7, expectedDate: noOriginalDate ? null : '2026-11-10T00:00:00.000Z' };
    const requests: unknown[] = []; let finish: (() => void) | undefined;
    // Controlled callback, no real order date or supplier communication is changed.
    const save = async (input: unknown) => { requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (mode === 'network') throw new Error('Kontrolliert unbestaetigte Terminaenderung'); await new Promise<void>(resolve => { finish = resolve; }); };
    host.addEventListener('order-date-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(ServerOrderExpectedDateDialog, { order, onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, mode, noOriginalDate });
  return { unexpected };
}

async function mountOrderDispatchProbe(page: Page, mode: 'pending' | 'network' = 'network', missingRecipient = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerOrderDispatchDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Versandprotokollprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode, missingRecipient }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerOrderDispatchDialog } = await import('/src/components/operations/ServerOrderDispatchDialog.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'order-dispatch-user', organizationId: 'order-dispatch-company', email: 'order-dispatch@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    localStorage.setItem('bauplan_beta_print_settings', JSON.stringify({ orientation: 'landscape' }));
    const host = document.createElement('div'); host.id = 'order-dispatch-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]'; host.dataset.originalPrintSettings = localStorage.getItem('bauplan_beta_print_settings')!;
    const order = { id: 'order-dispatch-1', number: 'BE-VERSAND-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', supplierId: 'supplier-nord', projectId: null, status: 'ORDERED' as const, expectedDate: null, totalAmount: '100', currency: 'EUR', version: 7, updatedAt: '2026-10-26T08:00:00.000Z', lines: [], supplier: { id: 'supplier-nord', code: 'L-NORD', name: 'Lieferant Nord', email: missingRecipient ? undefined : 'bestellung-werkhalle-nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@example.test' } };
    const requests: unknown[] = []; let finish: (() => void) | undefined;
    // Isolated callback: neither a real dispatch record nor any email is created.
    const save = async (input: unknown) => { requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (mode === 'network') throw new Error('Kontrolliert unbestaetigtes Versandprotokoll'); await new Promise<void>(resolve => { finish = resolve; }); };
    host.addEventListener('order-dispatch-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(ServerOrderDispatchDialog, { order, onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, mode, missingRecipient });
  return { unexpected };
}

async function mountOrderEmailProbe(page: Page, mode: 'pending' | 'network' = 'network', missingRecipient = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerOrderEmailDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Bestell-E-Mail-Probe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode, missingRecipient }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerOrderEmailDialog } = await import('/src/components/operations/ServerOrderEmailDialog.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'order-email-user', organizationId: 'order-email-company', email: 'order-email@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    localStorage.setItem('bauplan_beta_print_settings', JSON.stringify({ orientation: 'landscape' }));
    const host = document.createElement('div'); host.id = 'order-email-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]'; host.dataset.originalPrintSettings = localStorage.getItem('bauplan_beta_print_settings')!;
    const order = { id: 'order-email-1', number: 'BE-EMAIL-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', supplierId: 'supplier-nord', projectId: null, status: 'ORDERED' as const, expectedDate: null, totalAmount: '100', currency: 'EUR', version: 7, updatedAt: '2026-10-26T08:00:00.000Z', lines: [], supplier: { id: 'supplier-nord', code: 'L-NORD', name: 'Lieferant Nord', email: missingRecipient ? undefined : 'BESTELLUNG-WERKHALLE-NORD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@Example.TEST' } };
    const requests: unknown[] = []; let finish: (() => void) | undefined;
    // Synthetic callback only: no real email job, PDF attachment or SMTP delivery.
    const save = async (input: unknown) => { requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (mode === 'network') throw new Error('Kontrolliert unbestaetigter E-Mail-Auftrag'); await new Promise<void>(resolve => { finish = resolve; }); };
    host.addEventListener('order-email-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(ServerOrderEmailDialog, { order, onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, mode, missingRecipient });
  return { unexpected };
}

async function mountOrderAmendmentProbe(page: Page, mode: 'pending' | 'network' = 'network', empty = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerOrderCommercialAmendmentDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Bestellnachtragsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode, empty }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerOrderCommercialAmendmentDialog } = await import('/src/components/operations/ServerOrderCommercialAmendmentDialog.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'order-amendment-user', organizationId: 'order-amendment-company', email: 'order-amendment@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'order-amendment-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]';
    const order = { id: 'order-amendment-1', number: 'BE-NACHTRAG-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', supplierId: 'supplier-nord', projectId: null, status: 'ORDERED' as const, expectedDate: null, totalAmount: '104.25', currency: 'EUR', version: 7, updatedAt: '2026-10-26T08:00:00.000Z', lines: empty ? [] : Array.from({ length: 6 }, (_, index) => ({ id: `amendment-line-${index + 1}`, inventoryItemId: `item-${index + 1}`, quantity: index === 0 ? '2' : index === 1 ? '5' : '1', receivedQuantity: '0', unitPrice: index === 0 ? '25.1234' : index === 1 ? '10' : '1', totalPrice: index === 0 ? '50.25' : index === 1 ? '50' : '1', inventoryItem: { id: `item-${index + 1}`, name: index === 0 ? 'Träger · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ' : index === 1 ? 'Platte' : `Material ${index + 1} · Montageabschnitt Nord`, unit: index === 0 ? 'm' : 'Stk.' } })) };
    host.dataset.original = JSON.stringify(order); host.addEventListener('order-amendment-check', () => { host.dataset.after = JSON.stringify(order); });
    const requests: unknown[] = []; let finish: (() => void) | undefined;
    // Isolated callback, no real quantity, price or order is changed.
    const save = async (input: unknown) => { requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (mode === 'network') throw new Error('Kontrolliert unbestaetigter Bestellnachtrag'); await new Promise<void>(resolve => { finish = resolve; }); };
    host.addEventListener('order-amendment-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(ServerOrderCommercialAmendmentDialog, { order, onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, mode, empty });
  return { unexpected };
}

async function mountFollowUpOrderProbe(page: Page, mode: 'pending' | 'network' = 'network', empty = false) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerFollowUpOrderDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Nachbestellprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode, empty }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerFollowUpOrderDialog } = await import('/src/components/operations/ServerFollowUpOrderDialog.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'follow-up-user', organizationId: 'follow-up-company', email: 'follow-up@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'follow-up-order-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]';
    const sourceOrder = { id: 'source-order-1', number: 'BE-QUELLE-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', supplierId: 'supplier-nord', projectId: 'project-nord', status: 'RECEIVED' as const, expectedDate: null, totalAmount: '100', currency: 'EUR', version: 7, updatedAt: '2026-10-27T08:00:00.000Z', lines: [] };
    const inventoryItems = empty ? [] : [{ id: 'follow-item-1', name: 'Träger · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', sku: 'MAT-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', unit: 'm', unitPrice: '12.5678' }, { id: 'follow-item-2', name: 'Platte · Montageabschnitt Nord', sku: 'MAT-PLATTE-2', unit: 'Stk.', unitPrice: '5.1256' }];
    host.dataset.original = JSON.stringify({ sourceOrder, inventoryItems }); host.addEventListener('follow-up-order-check', () => { host.dataset.after = JSON.stringify({ sourceOrder, inventoryItems }); });
    const requests: unknown[] = []; let finish: (() => void) | undefined;
    // Isolated callback, no real follow-up, approval or supplier message is created.
    const save = async (input: unknown) => { requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (mode === 'network') throw new Error('Kontrolliert unbestaetigte Nachbestellung'); await new Promise<void>(resolve => { finish = resolve; }); };
    host.addEventListener('follow-up-order-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(ServerFollowUpOrderDialog, { sourceOrder, inventoryItems, onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, mode, empty });
  return { unexpected };
}

async function mountOrderDecisionProbe(page: Page, kind: 'cancel' | 'reject', mode: 'pending' | 'network' = 'network') {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const componentPath = kind === 'cancel' ? '/src/components/operations/ServerOrderCancelDialog.tsx' : '/src/components/operations/ServerOrderRejectDialog.tsx';
  const [componentResponse, mainResponse] = await Promise.all([page.request.get(componentPath), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Bestellaktionsprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, kind, mode }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: Component } = kind === 'cancel' ? await import('/src/components/operations/ServerOrderCancelDialog.tsx') : await import('/src/components/operations/ServerOrderRejectDialog.tsx');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'order-decision-user', organizationId: 'order-decision-company', email: 'order-decision@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'order-decision-probe'; host.dataset.writes = '0'; host.dataset.closed = '0'; host.dataset.requests = '[]';
    const order = { id: 'decision-order-1', number: 'BE-PRUEFUNG-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', version: 7, supplier: { id: 'supplier-nord', code: 'L-1', name: 'Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', status: 'ACTIVE' as const } };
    host.dataset.original = JSON.stringify(order); host.addEventListener('order-decision-check', () => { host.dataset.after = JSON.stringify(order); });
    const requests: unknown[] = []; let finish: (() => void) | undefined;
    // Isolated callback: no real order is rejected, cancelled, deleted or sent.
    const save = async (input: unknown) => { requests.push(input); host.dataset.requests = JSON.stringify(requests); host.dataset.writes = String(requests.length); if (mode === 'network') throw new Error('Kontrolliert unbestaetigte Bestellaktion'); await new Promise<void>(resolve => { finish = resolve; }); };
    host.addEventListener('order-decision-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Review() { const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true); return isAuthenticated && open ? h(Component, { order, onSave: save, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null; }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Review))));
  }, { reactUrl, rootUrl, kind, mode });
  return { unexpected };
}


async function mountLetterheadIntegrationProbe(page: Page) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(route.request().url()); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/settings/LetterheadPicker.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Briefpapierprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useEffect, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { default: Fields } = await import('/src/components/settings/DocumentTemplateFields.tsx');
    const { default: PaperToggle } = await import('/src/components/settings/PdfLetterheadToggle.tsx');
    const { defaultDocumentTemplate } = await import('/src/domain/documentTemplates.ts');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { DocumentDialog } = await import('/src/components/invoice/DocumentDialog.tsx');
    const { Button } = await import('/src/components/ui/button.tsx');
    const host = document.createElement('div'); host.id = 'letterhead-integration-probe'; host.dataset.changes = '0';
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Editor() {
      const [scope, setScope] = useState('company-a'), [template, setTemplate] = useState(defaultDocumentTemplate('quote')), [paper, setPaper] = useState('digital'), [busy, setBusy] = useState(false), [open, setOpen] = useState(true);
      useEffect(() => { const change = () => { setScope('company-b'); setTemplate(defaultDocumentTemplate('quote')); }; host.addEventListener('letterhead-switch-company', change); return () => host.removeEventListener('letterhead-switch-company', change); }, []);
      useEffect(() => { host.dataset.scope = scope; host.dataset.paper = paper; host.dataset.template = JSON.stringify(template); host.dataset.busy = String(busy); }, [scope, paper, template, busy]);
      return h(DialogAccountProvider, { organizationId: scope, userId: 'letterhead-user' },
        h(DocumentDialog, { open, onOpenChange: setOpen, busy, dirty: Boolean(template.letterhead), title: 'Briefpapier einrichten', summary: 'Eigene Firmenvorlage.', description: 'Eigenes Briefpapier und Belegtexte vor der Verwendung prüfen.', cancelLabel: 'Schließen', footer: h(Button, { disabled: busy, onClick: () => { host.dataset.reviewed = scope; } }, 'Vorlage prüfen') },
          h(Fields, { value: template, scopeKey: scope + ':quote', onBusyChange: setBusy, onChange: (next: unknown) => { host.dataset.changes = String(Number(host.dataset.changes) + 1); setTemplate(next); } }),
          h(PaperToggle, { paper, onChange: setPaper, disabled: busy, label: 'Mit Briefpapier für die Vorschau' })));
    }
    createRoot(host).render(h(DialogManagerProvider, null, h(Editor)));
  }, { reactUrl, rootUrl });
  return { unexpected };
}

async function chooseOwnLetterheadImage(page: Page, name = 'Eigenes-Firmenbriefpapier-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ.png') {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 1697;
    const context = canvas.getContext('2d')!; context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#0F766E'; context.font = 'bold 56px sans-serif'; context.fillText('Eigene Testfirma', 90, 130); context.fillRect(90, 165, 1020, 5);
    context.fillStyle = '#334155'; context.font = '24px sans-serif'; context.fillText('Eigener Firmenfuß · Testvorlage', 90, 1610);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Eigenes Briefpapier laden', { exact: true }).setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await expect(page.getByAltText('Vorschau des eingebetteten Briefpapiers', { exact: true })).toBeVisible();
}

function letterheadPdfFixture(pages: 1 | 2) {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  for (let index = 0; index < pages; index++) {
    if (index) pdf.addPage();
    pdf.setTextColor('#0F766E'); pdf.setFontSize(24); pdf.text('Eigene Testfirma', 18, 20);
    pdf.setDrawColor('#0F766E'); pdf.line(18, 28, 279, 28);
    pdf.setTextColor('#334155'); pdf.setFontSize(9); pdf.text('Synthetisches Briefpapier fuer die Importpruefung', 18, 198);
  }
  return { name: pages === 1 ? 'letterhead-import-one-page.pdf' : 'letterhead-import-two-pages.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf.output('arraybuffer')) };
}

async function mountCompanyOnboardingProbe(page: Page) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/onboarding/FirstLoginSetup.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Firmeneinrichtung fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useEffect, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { FirstLoginSetup } = await import('/src/components/onboarding/FirstLoginSetup.tsx');
    const host = document.createElement('div'); host.id = 'company-onboarding-probe'; host.dataset.account = 'a';
    const choose = (account: string) => localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'onboarding-user-' + account, organizationId: 'onboarding-firm-' + account, email: 'onboarding-' + account + '@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    choose('a');
    // This legacy, unscoped marker must not suppress setup for a different company.
    localStorage.setItem('bauplan_onboarding_completed', 'true');
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Session() {
      const [session, setSession] = useState({ account: 'a', version: 0 });
      useEffect(() => { const switchAccount = (event: Event) => { const account = (event as CustomEvent<string>).detail || 'a'; choose(account); host.dataset.account = account; setSession(previous => ({ account, version: previous.version + 1 })); }; host.addEventListener('company-onboarding-switch', switchAccount); return () => host.removeEventListener('company-onboarding-switch', switchAccount); }, []);
      return h(AuthProvider, { key: session.account + ':' + session.version }, h(DialogManagerProvider, null, h(FirstLoginSetup)));
    }
    createRoot(host).render(h(Session));
  }, { reactUrl, rootUrl });
  return { unexpected };
}

async function fillOnboardingCompany(page: Page, name = 'Werkstatt Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ GmbH') {
  const dialog = page.getByRole('dialog', { name: 'Firma einrichten', exact: true });
  await dialog.getByLabel('Firmenname einschließlich Rechtsform *', { exact: true }).fill(name);
  await dialog.getByLabel('Geschäftliche E-Mail *', { exact: true }).fill('team-nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@example.test');
  await dialog.getByLabel('Straße und Hausnummer *', { exact: true }).fill('Montageweg 17 · Werkhalle Nord');
  await dialog.getByLabel('Postleitzahl *', { exact: true }).fill('34117');
  await dialog.getByLabel('Ort *', { exact: true }).fill('Kassel');
  return dialog;
}

async function chooseOnboardingLogo(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 180; canvas.height = 72;
    const context = canvas.getContext('2d')!; context.fillStyle = '#0F766E'; context.fillRect(0, 0, 180, 72); context.fillStyle = '#FFFFFF'; context.font = 'bold 24px sans-serif'; context.fillText('Firma A', 25, 45);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const dialog = page.getByRole('dialog', { name: 'Firma einrichten', exact: true });
  await dialog.getByLabel('Firmenlogo (optional, PNG/JPG bis 1 MB)', { exact: true }).setInputFiles({ name: 'eigenes-logo.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await expect(dialog.getByAltText('Vorschau Ihres Firmenlogos', { exact: true })).toBeVisible();
  return 'data:image/png;base64,' + data;
}

async function mountInvoiceHistoryProbe(page: Page, mode: 'pages' | 'initial-error' | 'pending' | 'switch' = 'pages') {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerInvoiceHistoryDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Rechnungshistorienprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useEffect, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerInvoiceHistoryDialog } = await import('/src/components/operations/ServerInvoiceHistoryDialog.tsx');
    const { procurementApi } = await import('/src/services/api/procurement.api.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'history-probe-user', organizationId: 'history-probe-company', email: 'history-probe@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'invoice-history-probe'; host.dataset.closed = '0'; host.dataset.reads = '[]';
    const entry = (id: string) => ({ id, action: 'SUPPLIER_INVOICE_REJECTED' as const, actorId: 'manager-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', actorRole: 'MANAGER', occurredAt: '2026-10-25T08:00:00.000Z', fromStatus: 'PENDING_REVIEW' as const, toStatus: 'REJECTED' as const, previousVersion: 3, version: 4, savedMatchStatus: 'BLOCKED' as const, currentMatchStatus: 'BLOCKED' as const, reason: `Prüfung ${id}\nLiefermenge und Originalrechnung gemeinsam prüfen.\nReferenz-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ`, orderVersion: 7, priceDeviationOverride: null, originalFileName: `Originalrechnung-${id}-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ.pdf`, originalByteSize: 12345, originalSha256: 'a'.repeat(64) });
    const reads: Array<{ invoiceId: string; cursor: string | null }> = []; let finish: (() => void) | undefined;
    // Synthetic read-only pages, never a real audit-history acceptance test.
    procurementApi.getSupplierInvoiceHistory = async (invoiceId, cursor) => {
      reads.push({ invoiceId, cursor: cursor ?? null }); host.dataset.reads = JSON.stringify(reads);
      if (mode === 'initial-error') { if (reads.length === 1) throw new Error('Controlled initial history failure'); return { entries: [], nextCursor: null }; }
      if (mode === 'pending' || (mode === 'switch' && invoiceId === 'history-1')) { await new Promise<void>(resolve => { finish = resolve; }); return { entries: [entry('verspaetet')], nextCursor: null }; }
      if (mode === 'switch') return { entries: [entry('zweite-rechnung')], nextCursor: null };
      if (!cursor) return { entries: Array.from({ length: 8 }, (_, index) => entry(`aktuell-${index + 1}`)), nextCursor: 'older-cursor' };
      if (reads.length === 2) { await new Promise<void>(resolve => { finish = resolve; }); throw new Error('Controlled older history failure'); }
      return { entries: [entry('aktuell-1'), entry('aelter-9')], nextCursor: null };
    };
    host.addEventListener('invoice-history-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function History() {
      const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true), [invoice, setInvoice] = useState({ id: 'history-1', label: 'RE-HISTORIE-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ' });
      useEffect(() => { const switchInvoice = () => setInvoice({ id: 'history-2', label: 'RE-ZWEITE-456' }); host.addEventListener('invoice-history-switch', switchInvoice); return () => host.removeEventListener('invoice-history-switch', switchInvoice); }, []);
      return isAuthenticated && open ? h(ServerInvoiceHistoryDialog, { invoiceId: invoice.id, label: invoice.label, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null;
    }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(History))));
  }, { reactUrl, rootUrl, mode });
  return { unexpected };
}

async function mountOrderHistoryProbe(page: Page, mode: 'pages' | 'initial-error' | 'pending' | 'switch' = 'pages') {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/ServerOrderHistoryDialog.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Bestellhistorienprobe fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, mode }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useEffect, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { default: ServerOrderHistoryDialog } = await import('/src/components/operations/ServerOrderHistoryDialog.tsx');
    const { procurementApi } = await import('/src/services/api/procurement.api.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'order-history-user', organizationId: 'order-history-company', email: 'order-history@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'order-history-probe'; host.dataset.closed = '0'; host.dataset.reads = '[]';
    const entry = (id: string) => ({
      id, action: 'ORDER_EMAIL_FAILED' as const, actorId: 'manager-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', actorRole: 'MANAGER', occurredAt: '2026-10-25T08:00:00Z', fromStatus: 'APPROVED' as const, toStatus: 'ORDERED' as const, previousVersion: 6, version: 7,
      reason: `Prüfung ${id}\nLiefertermin und Lieferantenbestätigung gemeinsam prüfen.\nReferenz-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ`, previousExpectedDate: '2026-11-01', expectedDate: '2026-11-08', previousTotalAmount: '100.01', totalAmount: '125.05',
      lineChanges: [{ purchaseOrderLineId: `line-${id}`, inventoryItemId: 'item-1', sku: 'MAT-1', itemName: 'Träger-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', previousQuantity: '2', quantity: '2.5', previousUnitPrice: '50.1234', unitPrice: '50.1234', previousTotalPrice: '100.2468', totalPrice: '125.3085' }],
      parentOrderId: 'parent-order', parentOrderNumber: 'BE-ALT-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', followUpOrderId: 'next-order', followUpOrderNumber: 'BE-NEU-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      dispatchId: `dispatch-${id}`, dispatchChannel: 'EMAIL', recipient: 'orders-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@example.test', snapshotHash: 'a'.repeat(64), orderVersion: 7,
      confirmationId: `confirmation-${id}`, confirmationNumber: `AB-${id}-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ`, confirmationStatus: 'DEVIATION', isCurrentRevision: false,
      deliveryStatus: 'FAILED', deliveryAttempt: 2, deliveryError: 'Erster Versandfehler\nZweiter Versandfehler-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', providerMessageId: 'mailserver-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    });
    const reads: Array<{ orderId: string; cursor: string | null }> = []; let finish: (() => void) | undefined;
    // Controlled read-only history pages, never real dispatch or audit evidence.
    procurementApi.getOrderHistory = async (orderId, cursor) => {
      reads.push({ orderId, cursor: cursor ?? null }); host.dataset.reads = JSON.stringify(reads);
      if (mode === 'initial-error') { if (reads.length === 1) throw new Error('Controlled initial order history failure'); return { entries: [], nextCursor: null }; }
      if (mode === 'pending' || (mode === 'switch' && orderId === 'order-history-1')) { await new Promise<void>(resolve => { finish = resolve; }); return { entries: [entry('verspaetet')], nextCursor: null }; }
      if (mode === 'switch') return { entries: [entry('zweite-bestellung')], nextCursor: null };
      if (!cursor) return { entries: Array.from({ length: 8 }, (_, index) => entry(`aktuell-${index + 1}`)), nextCursor: 'older-cursor' };
      if (reads.length === 2) { await new Promise<void>(resolve => { finish = resolve; }); throw new Error('Controlled older order history failure'); }
      return { entries: [entry('aktuell-1'), entry('aelter-9')], nextCursor: null };
    };
    host.addEventListener('order-history-acknowledge', () => finish?.());
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function History() {
      const { isAuthenticated } = useAuth(); const [open, setOpen] = useState(true), [order, setOrder] = useState({ id: 'order-history-1', label: 'BE-HISTORIE-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ' });
      useEffect(() => { const switchOrder = () => setOrder({ id: 'order-history-2', label: 'BE-ZWEITE-456' }); host.addEventListener('order-history-switch', switchOrder); return () => host.removeEventListener('order-history-switch', switchOrder); }, []);
      return isAuthenticated && open ? h(ServerOrderHistoryDialog, { orderId: order.id, label: order.label, onClose: () => { host.dataset.closed = String(Number(host.dataset.closed) + 1); setOpen(false); } }) : null;
    }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(History))));
  }, { reactUrl, rootUrl, mode });
  return { unexpected };
}

async function mountProcurementReadoutProbe(page: Page, role: 'Admin' | 'Team' = 'Admin', writable = false) {
  const unexpected: string[] = [], requests: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() === 'GET' && path === '/api/delivery') { requests.push('delivery'); await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: [] }) }); return; }
    unexpected.push(`${request.method()} ${path}`); await route.abort();
  });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/OperationsBoard.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Einkaufsanzeige fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl, role, writable }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useEffect, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    const { ServerProcurementView } = await import('/src/components/operations/OperationsBoard.tsx');
    const { procurementApi } = await import('/src/services/api/procurement.api.ts');
    localStorage.setItem('bauplan_offline_user', JSON.stringify({ id: 'procurement-readout-user', organizationId: 'procurement-readout-company', email: 'procurement-readout@example.test', role: role === 'Admin' ? 'ADMIN' : 'USER', status: 'ACTIVE', permissions: [] }));
    const host = document.createElement('div'); host.id = 'procurement-readout-probe'; host.style.padding = '16px'; host.dataset.reads = '[]'; host.dataset.changes = '0';
    const order = (id: string, currency: string, totalAmount: string) => ({ id, number: `BE-${id}-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ`, supplierId: 'supplier-nord', supplier: { id: 'supplier-nord', name: 'Lieferant-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', code: 'NORD', status: 'ACTIVE' as const }, projectId: null, status: 'PARTIALLY_RECEIVED' as const, expectedDate: '2026-11-08', totalAmount, currency, version: 7, updatedAt: '2026-10-25T08:00:00Z', deliveryAddress: 'Baustellenweg 12\nTor 3 · 34117 Kassel', lines: [{ id: `line-${id}`, inventoryItemId: 'item-nord', quantity: '10', receivedQuantity: '4', unitPrice: '5', totalPrice: '50', inventoryItem: { id: 'item-nord', name: 'Träger-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', unit: 'm' } }] });
    const original = { id: 'original-1', fileName: 'Originalrechnung-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ.pdf', mimeType: 'application/pdf', byteSize: 12345, sha256: 'a'.repeat(64), createdAt: '2026-10-25T08:00:00Z', createdBy: 'user-1' };
    const invoice = (id: string, status: 'PENDING_REVIEW' | 'APPROVED' | 'PAID', matchStatus: 'MATCHED' | 'REVIEW_REQUIRED' | 'BLOCKED', currency: string, netAmount: string) => ({ id, number: `ER-${id}`, invoiceNumber: `RE-${id}-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ`, purchaseOrderId: 'USD', supplierId: 'supplier-nord', invoiceDate: '2026-10-25', dueDate: '2026-11-08', status, matchStatus, netAmount, currency, version: 3, approvedBy: null, approvedAt: null, paidBy: null, paidAt: null, originalDocument: original, lines: [] });
    const mixed = { purchaseOrders: [order('EUR', 'EUR', '100.01'), order('USD', 'USD', '200.25')], goodsReceipts: [], supplierInvoices: [invoice('USD', 'PENDING_REVIEW', 'MATCHED', 'USD', '100.01'), invoice('NULL', 'PENDING_REVIEW', 'REVIEW_REQUIRED', 'EUR', '0'), invoice('GUT', 'PAID', 'BLOCKED', 'CHF', '-25.5'), invoice('FREI', 'APPROVED', 'MATCHED', 'CHF', '5.55')] };
    const snapshot = (mode: string) => mode === 'empty' ? { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] } : mode === 'single' ? { ...mixed, purchaseOrders: mixed.purchaseOrders.map(value => ({ ...value, currency: 'USD' })) } : mode === 'missing' ? { ...mixed, purchaseOrders: mixed.purchaseOrders.map((value, index) => index ? { ...value, currency: '' } : value), supplierInvoices: mixed.supplierInvoices.map((value, index) => index === 0 ? { ...value, currency: 'not-a-currency' } : index === 1 ? { ...value, netAmount: '' } : value) } : mixed;
    let next = snapshot('single'); const reads: string[] = []; const record = (value: string) => { reads.push(value); host.dataset.reads = JSON.stringify(reads); };
    // Synthetic central snapshots and comparison responses; no real server writes.
    procurementApi.getDocumentInboxPage = async () => { record('inbox'); return { items: [], page: { total: 0, limit: 50, hasMore: false, nextCursor: null } }; };
    procurementApi.getDocumentInboxEmails = async () => { record('emails'); return []; };
    procurementApi.getOverview = async () => { record('overview'); return next; };
    procurementApi.getInvoiceReview = async invoiceId => {
      record(`review:${invoiceId}`);
      const withHistory = writable && role === 'Admin';
      return { invoiceId, invoiceNumber: mixed.supplierInvoices[0].invoiceNumber, invoiceVersion: 3, invoiceStatus: 'PENDING_REVIEW', savedMatchStatus: 'MATCHED', currentMatchStatus: 'BLOCKED', invoiceCurrency: 'USD', invoiceNetAmount: '100.01', orderId: 'USD', orderNumber: mixed.purchaseOrders[1].number, orderVersion: 7, orderCurrency: 'USD', checkedAt: '2026-10-25T08:00:00Z', priceTolerancePercent: 2, warnings: [], financialConsistency: { lineNetAmount: 100.01, ancillaryNetAmount: 0, allocatedNetAmount: 100.01, invoiceNetAmount: 100.01, totalsMatch: true },
        priceClarificationsAvailable: withHistory,
        priceHistory: withHistory ? { lookbackDays: 56, unavailable: false, impact: { comparedPositions: 1, extraNet: '20.01', savingsNet: '0.00' } } : undefined,
        lines: withHistory ? [{ id: 'invoice-line', purchaseOrderLineId: 'line-USD', description: 'Träger-Nord', unit: 'm',
          orderedQuantity: 10, receivedQuantity: 4, otherInvoicedQuantity: 0, availableQuantity: 4, invoiceQuantity: 10,
          orderUnitPrice: 10, invoiceUnitPrice: 10.001, priceDeviationPercent: 0.01, exceedsReceivedQuantity: true,
          priceOutsideTolerance: false, currentMatchStatus: 'BLOCKED', recentPrice: { state: 'compared', invoiceNumber: 'RE-ALT',
            invoiceDate: '2026-09-20', previousUnitNet: '8.0000', currentUnitNet: '10.0010', previousQuantity: '10', quantityDiffers: false,
            direction: 'increased', changePercent: 25.0125, netImpact: '20.01',
          },
        }] : [],
      };
    };
    procurementApi.recordPriceClarification = async (invoiceId, lineId, input) => {
      record(`clarification:${invoiceId}:${lineId}`);
      return { id: 'note-1', lineId, status: input.status, note: input.note, actorName: 'Mara Beispiel', updatedAt: '2026-10-25T08:00:00Z' };
    };
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Board() {
      const { isAuthenticated } = useAuth(); const [overview, setOverview] = useState(mixed);
      useEffect(() => { const choose = (event: Event) => { next = snapshot((event as CustomEvent<string>).detail); }; host.addEventListener('procurement-readout-select', choose); return () => host.removeEventListener('procurement-readout-select', choose); }, []);
      return isAuthenticated ? h(ServerProcurementView, { overview, runtimeMode: writable ? 'server-write' : 'server-readonly', currentUserRole: role, onOverviewChange: value => { host.dataset.changes = String(Number(host.dataset.changes) + 1); setOverview(value); } }) : null;
    }
    createRoot(host).render(h(AuthProvider, null, h(DialogManagerProvider, null, h(Board))));
  }, { reactUrl, rootUrl, role, writable });
  return { unexpected, requests };
}

async function mountDeliveryOverviewProbe(page: Page) {
  const unexpected: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => { unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`); await route.abort(); });
  const [componentResponse, mainResponse] = await Promise.all([page.request.get('/src/components/operations/SupplierDeliveryOverview.tsx'), page.request.get('/src/main.tsx')]);
  expect(componentResponse.ok()).toBe(true); expect(mainResponse.ok()).toBe(true);
  const reactUrl = (await componentResponse.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await mainResponse.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('React-Importpfade der Lieferübersicht fehlen.');
  await page.evaluate(async ({ reactUrl, rootUrl }) => {
    const reactModule = await import(reactUrl), rootModule = await import(rootUrl);
    const { createElement: h, useEffect, useState } = reactModule.default ?? reactModule, { createRoot } = rootModule.default ?? rootModule;
    const { default: SupplierDeliveryOverview } = await import('/src/components/operations/SupplierDeliveryOverview.tsx');
    const host = document.createElement('div'); host.id = 'delivery-overview-probe'; host.style.padding = '16px'; host.style.maxWidth = '100%';
    const order = (id: string, quantity: string, received: string, status: 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'ORDERED' = 'PARTIALLY_RECEIVED') => ({ id, number: `BE-${id}`, supplierId: 'supplier-nord', supplier: { id: 'supplier-nord', name: 'Lieferant-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', code: 'NORD' }, projectId: 'project-nord', projectNumber: 'BV-123', projectName: 'Bauvorhaben-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', status, expectedDate: '2026-10-24', totalAmount: '98765.43', currency: 'USD', version: 7, updatedAt: '2026-10-26T08:00:00Z', lines: [{ id: `line-${id}`, inventoryItemId: `item-${id}`, quantity, receivedQuantity: received, unitPrice: '1234.5678', totalPrice: '98765.43', inventoryItem: { id: `item-${id}`, name: `Montageprofil-${id}-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ`, unit: 'm' } }] });
    const confirmed = { ...order('AB', '10', '4'), dispatches: [{ id: 'dispatch-ab', orderVersion: 7, channel: 'EMAIL', status: 'SENT', recipient: 'orders@example.test', subject: null, note: null, snapshotHash: 'a'.repeat(64), attempts: 1, maxAttempts: 5, nextAttemptAt: null, lastError: null, providerMessageId: null, sentAt: null, sentBy: 'user-1', createdAt: '2026-10-20', updatedAt: '2026-10-20', confirmations: [{ id: 'confirmation-ab', purchaseOrderId: 'AB', dispatchId: 'dispatch-ab', confirmationNumber: 'AB-NORD', status: 'DEVIATION', confirmedExpectedDate: '2026-10-25', confirmedTotalAmount: '98765.43', confirmedCurrency: 'USD', notes: null, receivedAt: '2026-10-23', recordedBy: 'user-1', isCurrentRevision: true, appliesToCurrentOrder: true, confirmedLines: [{ orderLineId: 'line-AB', quantity: 8, unit: 'm', unitPrice: 1234.5678, confirmedExpectedDate: '2026-10-25', deviations: ['QUANTITY_CHANGED'] }] }] }] };
    const source = [order('WUNSCH', '10.125', '2.5'), confirmed, order('FERTIG', '10', '10', 'RECEIVED'), order('PRUEFEN', '10', '15', 'ORDERED')];
    host.dataset.original = JSON.stringify(source); host.addEventListener('delivery-overview-check', () => { host.dataset.after = JSON.stringify(source); });
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    // Real read-only presentation with synthetic order/confirmation snapshots.
    function Overview() {
      const [orders, setOrders] = useState(source);
      useEffect(() => { const update = (event: Event) => setOrders((event as CustomEvent<string>).detail === 'empty' ? [] : source.map(value => value.id === 'WUNSCH' ? { ...value, status: 'RECEIVED' as const, lines: value.lines.map(line => ({ ...line, receivedQuantity: line.quantity })) } : value)); host.addEventListener('delivery-overview-snapshot', update); return () => host.removeEventListener('delivery-overview-snapshot', update); }, []);
      return h(SupplierDeliveryOverview, { orders, today: '2026-10-26' });
    }
    createRoot(host).render(h(Overview));
  }, { reactUrl, rootUrl });
  return { unexpected };
}

async function seedCentDisplayWorkspace(page: Page) {
  await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  // Synthetic records in this isolated browser context, never a production account.
  await page.evaluate(today => {
    const store = JSON.parse(localStorage.getItem('bauplan_beta_store') || '{}');
    store.projects = [
      { id: 'PRJ-CENT', title: 'Centprojekt', subtitle: 'Geldanzeige prüfen', date: today, status: 'Aktiv', amount: 1234567.89, projectPhases: [{ id: 'PRJ-CENT-PH-001', name: 'Montage', order: 0, area: 'assembly', plannedStart: today, plannedEnd: today, workdays: 1, plannedHours: 1, predecessorIds: [], status: 'Geplant' }] },
      { id: 'PRJ-ZERO', title: 'Nullprojekt', subtitle: 'Echter Nullbetrag', date: today, status: 'Aktiv', amount: 0 },
    ];
    store.quotes = [{ id: 'ANG-CENT', title: 'Centangebot', subtitle: 'Mengen sind keine Geldbeträge', date: today, status: 'Entwurf', amount: 1250.6, discountPercent: 5, paymentTermsDays: 14, lineItems: [{ id: 'POS-CENT', description: 'Cent-Montage', quantity: 2.5, unitPrice: 500.24, unit: 'm' }] }];
    store.invoices = [{ id: 'RE-CENT', title: 'Centrechnung', subtitle: 'Netto, Steuer und Skonto', date: today, serviceDate: today, dueDate: today, status: 'Entwurf', amount: 100.01, taxRate: 19, discountPercent: 2, discountDays: 7, paymentTermsDays: 14, lineItems: [{ id: 'POS-RE', description: 'Cent-Reparatur', quantity: 1, unitPrice: 100.01, unit: 'Std' }] }];
    store.purchaseOrders = []; store.supplierInvoices = []; store.projectTimeEntries = []; store.projectDirectCostEntries = [];
    localStorage.setItem('bauplan_beta_store', JSON.stringify(store));
  }, isoDateDaysFromNow(0));
  await page.reload();
}

 test.describe("Desktop beta smoke", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_offline_user");
      localStorage.removeItem("bauplan_beta_user");
      localStorage.removeItem("bauplan_beta_store");
      localStorage.removeItem("bauplan_beta_print_settings");
      localStorage.removeItem("bauplan_beta_calculation_profile");
      localStorage.removeItem("bauplan_buddy_company_archive_reviews_v1");
      localStorage.removeItem("bauplan_buddy_company_archive_reviews_v2");
    });
    await page.goto("/#/login", { waitUntil: "domcontentloaded" });
    try {
      await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible({
        timeout: 15000,
      });
    } catch {
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible({
        timeout: 15000,
      });
    }
  });

  test("logs in and opens the dashboard without runtime errors", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") runtimeErrors.push(message.text());
    });

    // Regular login has an already configured company. The separate first-login
    // case below verifies the setup dialog, which correctly hides the dashboard.
    await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
    await page.getByRole("button", { name: "Anmelden" }).click();

    await expect(page).toHaveURL(/#\/dashboard/);
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Seitenleiste umschalten" }),
    ).toBeVisible();
    await expect(page.getByText("Lokal und offline nutzbar")).toBeVisible();
    expect(runtimeErrors).toEqual([]);
  });

  for (const width of [1280, 320]) {
    test(`shows the skip link only for keyboard focus at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      const skipLink = page.getByRole('link', { name: 'Zum Hauptinhalt springen', exact: true });
      await expect(skipLink).toHaveCount(1);
      await expect(skipLink).toHaveCSS('opacity', '0');
      expect(await skipLink.evaluate(element => element.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);

      await page.keyboard.press('Tab');
      await expect(skipLink).toBeFocused();
      await expect(skipLink).toHaveCSS('opacity', '1');
      await expect(skipLink).toHaveCSS('text-decoration-line', 'none');
      await expect(skipLink).toHaveCSS('transition-duration', '0s');
      const bounds = await skipLink.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(12);
      expect(bounds!.y).toBeGreaterThanOrEqual(12);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width - 12);
      expect(await skipLink.evaluate(element => element.matches(':focus-visible'))).toBe(true);
      await testInfo.attach(`skip-link-${width}-light`, { body: await page.screenshot(), contentType: 'image/png' });

      // Large text must neither peek out while hidden nor clip the label.
      await page.evaluate(() => {
        document.documentElement.classList.add('dark');
        document.documentElement.setAttribute('data-font-size', 'extra-large');
      });
      await expect(skipLink).toHaveCSS('opacity', '1');
      expect(await skipLink.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      expect(await skipLink.evaluate(element => {
        const style = getComputedStyle(element);
        const luminance = (color: string) => {
          const channels = color.match(/[\d.]+/g)!.slice(0, 3).map(value => Number(value) / 255);
          const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
          return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
        };
        const foreground = luminance(style.color), background = luminance(style.backgroundColor);
        return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
      })).toBeGreaterThanOrEqual(4.5);
      await testInfo.attach(`skip-link-${width}-dark-large`, { body: await page.screenshot(), contentType: 'image/png' });

      await page.getByLabel('E-Mail', { exact: true }).click();
      await expect(skipLink).toHaveCSS('opacity', '0');
      expect(await skipLink.evaluate(element => element.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
      await page.keyboard.press('Shift+Tab');
      await expect(skipLink).toBeFocused();
      await expect(skipLink).toHaveCSS('opacity', '1');
      await page.keyboard.press('Enter');
      await expect(page.locator('#main-content')).toBeFocused();
      await expect(page).toHaveURL(/#\/login$/);
      await expect(skipLink).toHaveCSS('opacity', '0');
      await page.keyboard.press('Tab');
      await expect(page.getByLabel('E-Mail', { exact: true })).toBeFocused();
    });
  }

  test('keeps the skip link on the current workspace route and skips its header', async ({ page }) => {
    // This scenario covers a configured company. The separate modal guard
    // must continue to keep keyboard focus inside first-login setup.
    await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(page).toHaveURL(/#\/dashboard/);
    for (const route of ['invoices', 'operations']) {
      await page.goto(`/#/${route}`);
      // Hash-only navigation deliberately retains focus. Exercise a fresh
      // page entry here, as on login, rather than assuming an SPA resets it.
      await page.reload();
      await expect(page.locator('#main-content')).toHaveCount(1);
      const skipLink = page.getByRole('link', { name: 'Zum Hauptinhalt springen', exact: true });
      await expect(skipLink).toHaveCSS('opacity', '0');
      await page.keyboard.press('Tab');
      await expect(skipLink).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('#main-content')).toBeFocused();
      await expect(page).toHaveURL(new RegExp(`#/${route}$`));
      await expect(skipLink).toHaveCSS('opacity', '0');
    }
  });

  test('uses native keyboard focus rather than marking mouse-clicked buttons', async ({ page }, testInfo) => {
    const passwordButton = page.getByRole('button', { name: 'Passwort anzeigen', exact: true });
    await passwordButton.click();
    const toggled = page.getByRole('button', { name: 'Passwort verbergen', exact: true });
    await expect(toggled).toBeFocused();
    expect(await toggled.evaluate(element => element.matches(':focus-visible'))).toBe(false);
    await expect(toggled).not.toHaveClass(/(?:^|\s)focus-visible(?:\s|$)/);
    await expect(toggled).toHaveCSS('outline-style', 'none');
    await toggled.click();
    await expect(page.getByLabel('Passwort', { exact: true })).toHaveAttribute('type', 'password');
    await page.keyboard.press('Tab');
    const login = page.getByRole('button', { name: 'Anmelden', exact: true });
    await expect(login).toBeFocused();
    expect(await login.evaluate(element => element.matches(':focus-visible'))).toBe(true);
    await expect(login).toHaveCSS('outline-style', 'solid');
    await expect(login).toHaveCSS('outline-width', '3px');
    await testInfo.attach('native-keyboard-focus', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test('uses keyboard navigation shortcuts without changing the workspace route', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(page).toHaveURL(/#\/dashboard/);
    await page.setViewportSize({ width: 1280, height: 900 });
    const sidebar = page.locator('[data-sidebar="sidebar"]').first();
    await expect(sidebar).toBeVisible();
    await page.keyboard.press('Alt+2');
    await expect(sidebar).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await sidebar.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Alt+1');
    await expect(page.locator('#main-content')).toBeFocused();
    await expect(page).toHaveURL(/#\/dashboard$/);
  });

  test('keeps keyboard Tab inside the first-login window and skips disabled actions', async ({ page }, testInfo) => {
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Firma einrichten', exact: true });
    await expect(dialog).toBeVisible();
    const first = dialog.locator('input').first();
    const close = dialog.getByRole('button', { name: 'Dialog schließen', exact: true });
    await expect(dialog.getByRole('button', { name: 'Weiter', exact: true })).toBeDisabled();
    await first.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    for (let step = 0; step < 20; step += 1) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
      expect(await page.evaluate(() => (document.activeElement as HTMLButtonElement | null)?.disabled)).not.toBe(true);
    }
    await testInfo.attach('window-keyboard-focus', { body: await page.screenshot(), contentType: 'image/png' });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/dashboard$/);
  });

  for (const width of [1280, 900, 390, 320]) {
    test(`keeps navigation controls clean and the current page explicit at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
      await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
      await expect(page).toHaveURL(/#\/dashboard$/);
      const trigger = page.getByRole('button', { name: 'Seitenleiste umschalten', exact: true });
      const navigation = page.getByRole('navigation', { name: 'Hauptnavigation', exact: true });
      if (width < 768) await trigger.click();
      await expect(navigation).toBeVisible();
      await expect(navigation.locator('a[aria-current="page"]')).toHaveCount(1);
      await expect(navigation.locator('a[aria-current="page"]')).toHaveText('Dashboard');
      if (width < 768) {
        await expect(navigation.locator('a[aria-current="page"]')).toBeFocused();
        expect(await page.locator('[data-sidebar="sidebar"][data-mobile="true"]').evaluate(element => {
          const channels = getComputedStyle(element).backgroundColor.match(/[\d.]+/g);
          return channels?.length === 3 ? 1 : Number(channels?.[3]);
        })).toBe(1);
      }
      for (const link of await navigation.getByRole('link').all()) {
        await expect(link).toHaveCSS('text-decoration-line', 'none');
      }
      const projects = navigation.getByRole('link', { name: 'Projekte', exact: true });
      await projects.hover();
      await expect(projects).toHaveCSS('text-decoration-line', 'none');
      await projects.click();
      await expect(page).toHaveURL(/#\/projects$/);
      await expect(page.getByRole('heading', { name: 'Projekte', level: 1, exact: true })).toBeVisible();
      if (width < 768) {
        await expect(navigation).toHaveCount(0);
        await trigger.click();
      }
      const current = navigation.locator('a[aria-current="page"]');
      await expect(current).toHaveCount(1);
      await expect(current).toHaveText('Projekte');
      await expect(current).toHaveAttribute('data-active', 'true');
      await expect(current).toHaveCSS('font-weight', '600');
      if (width < 768) await expect(current).toBeFocused();
      await expect(navigation.getByRole('link', { name: 'Dashboard', exact: true })).not.toHaveAttribute('aria-current');
      // A newly opened mobile sheet is already "visible" while entering from
      // offscreen. Require its final on-screen position, not just visibility.
      await expect.poll(async () => (await navigation.boundingBox())?.x ?? -Infinity).toBeGreaterThanOrEqual(-1);
      const bounds = await navigation.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(-1);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
      await testInfo.attach(`navigation-${width}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });

      await current.focus();
      await page.keyboard.press('Control+b');
      const desktopState = page.locator('[data-collapsible][data-side="left"][data-state]');
      if (width < 768) {
        await expect(navigation).toHaveCount(0);
        await page.keyboard.press('Alt+2');
        await expect(trigger).toBeFocused();
        await expect(navigation).toHaveCount(0);
      } else {
        await expect(desktopState).toHaveAttribute('data-state', 'collapsed');
        await page.keyboard.press('Alt+2');
        await expect(trigger).toBeFocused();
        await expect(desktopState).toHaveAttribute('data-state', 'collapsed');
        await trigger.press('Control+b');
        await expect(desktopState).toHaveAttribute('data-state', 'expanded');
      }
      await page.getByPlaceholder('Projektname eingeben').click();
      await page.keyboard.press('Control+b');
      if (width < 768) {
        await expect(navigation).toHaveCount(0);
        await trigger.click();
      } else await expect(desktopState).toHaveAttribute('data-state', 'expanded');
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await expect(navigation.locator('a[aria-current="page"]')).toHaveCSS('text-decoration-line', 'none');
      await testInfo.attach(`navigation-${width}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      await expect(page).toHaveURL(/#\/projects$/);
    });
  }

  for (const width of [1280, 900, 390, 320]) {
    test(`keeps creation and filtering clear and fitted at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1100 });
      await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
      await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
      await expect(page).toHaveURL(/#\/dashboard$/);
      await page.goto('/#/documents');
      const creation = page.getByRole('group', { name: 'Neuer Eintrag', exact: true });
      const filters = page.getByRole('group', { name: 'Suchen & filtern', exact: true });
      const toolbar = creation.locator('..');
      const draft = creation.getByLabel('Dokumentname eingeben', { exact: true });
      const create = creation.getByRole('button', { name: 'Dokument anlegen', exact: true });
      const search = filters.getByLabel('Dokumente filtern', { exact: true });
      await expect(create).toBeDisabled();
      await expect(creation.getByRole('button', { name: 'Datei importieren', exact: true })).toBeVisible();
      await expect(creation.getByRole('button', { name: 'Datei verlinken', exact: true })).toBeVisible();

      const title = `E2E Montagebericht ${width}`;
      await draft.fill(title);
      await draft.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
      await expect(draft).toHaveValue(title);
      await expect(page.getByText(title, { exact: true })).toHaveCount(0);
      await draft.press('Enter');
      await expect(draft).toHaveValue('');
      await expect(create).toBeDisabled();
      await expect(page.getByText(title, { exact: true })).toBeVisible();

      await draft.fill('Noch nicht fertiger Entwurf');
      await search.fill('nicht-vorhanden');
      await search.press('Enter');
      await expect(filters.getByRole('status')).toContainText('0 von');
      await expect(draft).toHaveValue('Noch nicht fertiger Entwurf');
      await filters.getByLabel('Dokumente sortieren', { exact: true }).selectOption('title');
      await filters.getByRole('button', { name: 'Filter löschen', exact: true }).click();
      await expect(search).toHaveValue('');
      await expect(filters.getByLabel('Dokumente sortieren', { exact: true })).toHaveValue('title');
      await expect(draft).toHaveValue('Noch nicht fertiger Entwurf');
      await expect(page.getByText(title, { exact: true })).toBeVisible();

      // A narrow working area on a wide monitor must not use viewport-only
      // multi-column widths. Keep the viewport fixed while shrinking the card.
      for (const containerWidth of width === 1280 ? [280, 520, 960] : [0]) {
        await toolbar.locator('..').evaluate((card, size) => {
          (card as HTMLElement).style.width = size ? `${size}px` : '';
          (card as HTMLElement).style.maxWidth = '100%';
        }, containerWidth);
        for (const group of [creation, filters]) {
          const groupBounds = await group.boundingBox();
          expect(groupBounds).not.toBeNull();
          for (const control of await group.locator('input, select, button').all()) {
            const bounds = await control.boundingBox();
            expect(bounds).not.toBeNull();
            expect(bounds!.height).toBeGreaterThanOrEqual(44);
            expect(bounds!.x).toBeGreaterThanOrEqual(groupBounds!.x - 1);
            expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(groupBounds!.x + groupBounds!.width + 1);
            expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
            expect(await control.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
          }
          expect(await group.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
        }
        const statusBounds = await filters.getByLabel('Dokumente nach Status filtern', { exact: true }).boundingBox();
        const sortBounds = await filters.getByLabel('Dokumente sortieren', { exact: true }).boundingBox();
        if (Math.abs(statusBounds!.y - sortBounds!.y) < 1) {
          const filterBounds = await filters.boundingBox();
          expect(Math.abs(sortBounds!.x + sortBounds!.width - filterBounds!.x - filterBounds!.width)).toBeLessThanOrEqual(1);
        }
        if (containerWidth === 280) await testInfo.attach('toolbar-wide-screen-280px-container', { body: await toolbar.screenshot(), contentType: 'image/png' });
      }
      await toolbar.locator('..').evaluate(card => { (card as HTMLElement).style.width = ''; });
      await testInfo.attach(`toolbar-${width}-light`, { body: await toolbar.screenshot(), contentType: 'image/png' });
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      // Wait for real theme colors, not an intermediate transition frame.
      const cardBackground = await toolbar.locator('..').evaluate(card => getComputedStyle(card).backgroundColor);
      for (const control of await toolbar.locator('input, select').all()) {
        await expect(control).toHaveCSS('background-color', cardBackground);
      }
      await testInfo.attach(`toolbar-${width}-dark`, { body: await toolbar.screenshot(), contentType: 'image/png' });
      await page.reload();
      await expect(page.getByText(title, { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Dokumente', level: 1 })).toBeVisible();
    });
  }

  test('shares named list controls across all six modules without bypassing customer selection', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(page).toHaveURL(/#\/dashboard$/);
    for (const flow of entityFlows) {
      await page.goto(flow.path);
      const creation = page.getByRole('group', { name: 'Neuer Eintrag', exact: true });
      const filters = page.getByRole('group', { name: 'Suchen & filtern', exact: true });
      const create = creation.getByRole('button', { name: flow.addLabel, exact: true });
      const draft = creation.getByLabel(flow.placeholder, { exact: true });
      // EntityPage may retain its in-memory fields between local list routes.
      // Establish empty prerequisites explicitly; this test does not change
      // or assert a new cross-route draft persistence policy.
      await draft.fill('');
      const requiresCustomer = ['/#/projects', '/#/quotes', '/#/invoices'].includes(flow.path);
      if (requiresCustomer) await creation.getByRole('combobox').selectOption('');
      await expect(create).toBeDisabled();
      await expect(filters.getByRole('textbox')).toHaveCount(1);
      await expect(filters.getByRole('combobox')).toHaveCount(2);
      await draft.fill(flow.title);
      if (requiresCustomer) {
        const customer = creation.getByRole('combobox');
        await expect(customer).toHaveValue('');
        await expect(create).toBeDisabled();
        await draft.press('Enter');
        await expect(draft).toHaveValue(flow.title);
        await expect(page.getByText(flow.title, { exact: true })).toHaveCount(0);
        await customer.selectOption({ index: 1 });
        await expect(create).toBeEnabled();
        expect((await customer.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      } else await expect(create).toBeEnabled();
    }
  });

  for (const width of [1280, 900, 390, 320]) {
    test(`keeps page header actions readable and fitted at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1100 });
      await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
      await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
      await expect(page).toHaveURL(/#\/dashboard$/);
      await page.goto('/#/projects');
      const localHeading = page.getByRole('heading', { name: 'Projekte', level: 1, exact: true });
      await localHeading.evaluate(heading => {
        heading.closest('header')!.setAttribute('data-header-probe', 'local');
        heading.textContent = 'BauvorhabenDokumentenzusammenstellungNordbaustelleFreigabe';
        heading.nextElementSibling!.textContent = 'projektkoordination.nordbaustelle@beispielunternehmen.test';
      });
      const localHeader = page.locator('[data-header-probe="local"]');
      await expect(localHeader.locator('h1, p')).toHaveCount(2);
      for (const text of await localHeader.locator('h1, p').all()) {
        expect(await text.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      }
      if (width === 320) await testInfo.attach('local-page-header-320-long-text', { body: await localHeader.screenshot(), contentType: 'image/png' });

      await mountPageHeaderProbe(page);
      const host = page.locator('#page-header-probe');
      const header = host.getByRole('region');
      const actions = header.getByRole('group', { name: /^Aktionen für Angebote/ });
      const link = actions.getByRole('link');
      await expect(link).toHaveAttribute('href', '/#/documents');
      await expect(actions.getByRole('button', { name: 'Noch nicht zur Bearbeitung freigegeben', exact: true })).toBeDisabled();
      await expect(actions.getByRole('button', { name: 'Angebotsunterlagen werden zur Freigabe vorbereitet', exact: true })).toBeDisabled();

      for (const size of width === 1280 ? [280, 520, 960] : [width - 32]) {
        await host.evaluate((element, size) => { element.style.width = `${size}px`; }, size);
        const headerBounds = (await header.boundingBox())!;
        for (const element of await header.locator('h1, p, button, a.button').all()) {
          const bounds = (await element.boundingBox())!;
          expect(bounds.x).toBeGreaterThanOrEqual(headerBounds.x - 1);
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(headerBounds.x + headerBounds.width + 1);
          expect(await element.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
          expect(await element.evaluate(node => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
          if (await element.evaluate(node => node.matches('button, a.button'))) expect(bounds.height).toBeGreaterThanOrEqual(44);
        }
        const icon = (await actions.getByRole('button', { name: 'Ansicht vergrößern', exact: true }).boundingBox())!;
        expect(Math.abs(icon.height - icon.width)).toBeLessThanOrEqual(1);
        if (size === 280) await testInfo.attach('page-header-wide-screen-280px-container', { body: await header.screenshot(), contentType: 'image/png' });
      }
      await actions.getByRole('button', { name: 'Ausgewählte Angebote als Auftragsbestätigung weiterverarbeiten', exact: true }).click();
      await expect(host).toHaveAttribute('data-clicks', '1');
      await actions.getByRole('button', { name: 'ProjektunterlagenfreigabeNordbaustelleWiederherstellungsprüfung', exact: true }).click();
      await expect(host).toHaveAttribute('data-clicks', '2');
      await testInfo.attach(`page-header-${width}-light`, { body: await header.screenshot(), contentType: 'image/png' });
      await page.evaluate(() => {
        document.documentElement.classList.add('dark');
        document.documentElement.style.fontSize = '24px';
      });
      await expect(header).toHaveCSS('background-color', await page.evaluate(() => {
        const probe = document.createElement('div'); probe.style.background = 'hsl(var(--card))';
        document.body.append(probe); const color = getComputedStyle(probe).backgroundColor; probe.remove(); return color;
      }));
      for (const element of await header.locator('h1, p, button, a.button').all()) {
        expect(await element.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
        expect(await element.evaluate(node => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
      }
      await testInfo.attach(`page-header-${width}-dark-large`, { body: await header.screenshot(), contentType: 'image/png' });
      await expect(page).toHaveURL(/#\/projects$/);
    });
  }

  for (const [width, position] of [[1280, 'popper'], [900, 'popper'], [390, 'popper'], [320, 'popper'], [390, 'item-aligned']] as const) {
    test(`keeps long selections usable above their dialog at ${width}px in ${position} mode`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 800 });
      await mountSelectProbe(page, position);
      const namedDialog = page.getByRole('dialog', { name: 'Kundenauswahl prüfen', exact: true });
      await expect(namedDialog).toBeVisible();
      await namedDialog.evaluate(element => element.setAttribute('data-select-probe-owner', 'true'));
      // Radix hides the background dialog from the accessibility tree while
      // the portalled listbox is active. Retain its actual DOM identity for
      // layer comparisons instead of searching a temporarily hidden role.
      const dialog = page.locator('[data-select-probe-owner="true"]');
      const trigger = dialog.getByRole('combobox', { name: 'Kunde aus Firmendaten auswählen', exact: true });
      const host = page.locator('#select-probe');
      await expect(dialog.getByRole('combobox', { name: 'Deaktivierte Auswahl', exact: true })).toBeDisabled();
      await expect(trigger).toBeVisible();
      await trigger.press('ArrowDown');
      const list = page.getByRole('listbox');
      await expect(list).toBeVisible();
      expect(Number(await list.evaluate(element => getComputedStyle(element).zIndex))).toBe(Number(await dialog.evaluate(element => getComputedStyle(element).zIndex)) + 1);
      expect(await dialog.evaluate((element) => element.contains(document.querySelector('[role="listbox"]')))).toBe(false);
      const first = list.getByRole('option', { name: 'K-100 · Beispiel GmbH', exact: true });
      const north = list.getByRole('option', { name: 'K-101 · Nordbaustellenkoordination und Projektunterlagenverwaltungsgesellschaft GmbH', exact: true });
      await expect(first).toBeFocused();
      await expect(list.getByRole('option', { name: 'Nicht freigegebener Kunde', exact: true })).toHaveAttribute('aria-disabled', 'true');
      await page.keyboard.press('ArrowDown');
      await expect(north).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(list).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect(trigger).toContainText('Nordbaustellenkoordination und Projektunterlagenverwaltungsgesellschaft GmbH');
      await expect(host).toHaveAttribute('data-changes', '1');
      expect(await trigger.evaluate(element => element.scrollHeight <= element.clientHeight + 1 && element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      await trigger.press('Enter');
      await expect(north).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(list).toHaveCount(0);
      await expect(dialog).toBeVisible().catch(async error => {
        console.log('Auswahl-Escape-Diagnose:', await host.getAttribute('data-trace'));
        throw error;
      });
      await expect(trigger).toBeFocused();
      await expect(host).toHaveAttribute('data-changes', '1');
      await trigger.click();
      await expect(list).toBeVisible();
      await expect.poll(async () => list.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return bounds.x >= -1 && bounds.y >= -1 && bounds.right <= innerWidth + 1 && bounds.bottom <= innerHeight + 1;
      })).toBe(true);
      for (const option of await list.getByRole('option').all()) {
        // Fractional transform coordinates can subtract to 43.99998 for
        // a real 44px row. Assert its canonical layout/minimum heights.
        expect(await option.evaluate(element => (element as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(44);
        expect(await option.evaluate(element => Number.parseFloat(getComputedStyle(element).minHeight))).toBeGreaterThanOrEqual(44);
        expect(await option.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      }
      await testInfo.attach(`selection-${width}-${position}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      const last = list.getByRole('option', { name: 'K-224 · Projektkunde 25', exact: true });
      await last.scrollIntoViewIfNeeded();
      await last.click();
      await expect(host).toHaveAttribute('data-changes', '2');
      await expect(trigger).toContainText('K-224 · Projektkunde 25');
      await trigger.press('Enter');
      await page.keyboard.press('Home');
      await expect(first).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(host).toHaveAttribute('data-changes', '3');
      await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
      await trigger.click();
      await expect(list).toBeVisible();
      await expect.poll(async () => list.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return bounds.x >= -1 && bounds.y >= -1 && bounds.right <= innerWidth + 1 && bounds.bottom <= innerHeight + 1;
      })).toBe(true);
      const popoverColor = await page.evaluate(() => {
        const probe = document.createElement('div'); probe.style.background = 'hsl(var(--popover))'; document.body.append(probe);
        const color = getComputedStyle(probe).backgroundColor; probe.remove(); return color;
      });
      await expect(list).toHaveCSS('background-color', popoverColor);
      await testInfo.attach(`selection-${width}-${position}-dark-large`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      await page.keyboard.press('Escape');
      await expect(list).toHaveCount(0);
      await expect(dialog).toBeVisible();
    });
  }

  for (const [width, modal] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test(`keeps compact popups usable above their dialog at ${width}px (modal=${modal})`, async ({ page }, testInfo) => {
      const runtimeErrors: string[] = [];
      page.on('pageerror', error => runtimeErrors.push(error.message));
      await page.setViewportSize({ width, height: 800 });
      await mountPopoverProbe(page, modal);
      const namedDialog = page.getByRole('dialog', { name: 'Projektangaben prüfen', exact: true });
      await expect(namedDialog).toBeVisible();
      await namedDialog.evaluate(element => element.setAttribute('data-popover-probe-owner', 'true'));
      const dialog = page.locator('[data-popover-probe-owner="true"]');
      const trigger = dialog.getByRole('button', { name: 'Projektnotiz bearbeiten', exact: true });
      const popup = page.getByRole('dialog', { name: 'Projektnotiz', exact: true });
      const withinViewport = async (surface = popup) => {
        await expect.poll(async () => surface.evaluate(element => {
          const bounds = element.getBoundingClientRect();
          return bounds.x >= -1 && bounds.y >= -1 && bounds.right <= innerWidth + 1 && bounds.bottom <= innerHeight + 1;
        })).toBe(true);
      };
      await trigger.press('Enter');
      await expect(popup).toBeVisible();
      expect(Number(await popup.evaluate(element => getComputedStyle(element).zIndex))).toBe(Number(await dialog.evaluate(element => getComputedStyle(element).zIndex)) + 1);
      expect(await dialog.evaluate(element => element.contains(document.querySelector('[aria-labelledby="popup-note-title"]')))).toBe(false);
      await withinViewport();
      await expect(popup.getByRole('textbox', { name: 'Kundenreferenz', exact: true })).toBeFocused();
      await page.keyboard.press('Tab');
      const note = popup.getByRole('textbox', { name: 'Notiz zum Projekt', exact: true });
      await expect(note).toBeFocused();
      await note.fill('Entwurf bleibt beim Schließen der Zusatzansicht erhalten.');
      await page.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await expect(trigger).toBeFocused();
      for (let attempt = 0; attempt < 3; attempt++) {
        await trigger.press('Enter');
        await expect(popup.getByRole('textbox', { name: 'Kundenreferenz', exact: true })).toBeFocused();
        await expect(note).toHaveValue('Entwurf bleibt beim Schließen der Zusatzansicht erhalten.');
        await page.keyboard.press('Escape');
        await expect(popup).toHaveCount(0);
        await expect(dialog).toBeVisible();
        await expect(trigger).toBeFocused();
      }
      await trigger.click();
      if (modal) {
        await expect(popup.getByRole('textbox', { name: 'Kundenreferenz', exact: true })).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(popup.getByRole('button', { name: 'Notiz übernehmen', exact: true })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(popup.getByRole('textbox', { name: 'Kundenreferenz', exact: true })).toBeFocused();
        await page.keyboard.press('Escape');
      } else {
        // The long popup correctly covers the earlier project field when it
        // flips upwards. Use the visible result below the trigger as the real
        // outside target; do not force a click through the popup surface.
        await dialog.getByLabel('Ausgewählter Liefertermin', { exact: true }).click();
      }
      await expect(popup).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await trigger.click();
      await testInfo.attach(`popover-${width}-${modal}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      await popup.getByRole('button', { name: 'Notiz übernehmen', exact: true }).click();
      await expect(page.locator('#popover-probe')).toHaveAttribute('data-applied', '1');
      await expect(trigger).toBeFocused();
      // Actual shared calendar, not a hand-drawn calendar-like test fixture.
      const dateTrigger = dialog.getByRole('button', { name: 'Liefertermin auswählen', exact: true });
      await dateTrigger.click();
      const calendar = page.getByRole('dialog', { name: 'Liefertermin', exact: true });
      await expect(calendar).toBeVisible();
      await withinViewport(calendar);
      await calendar.getByRole('gridcell', { name: '20', exact: true }).click();
      await expect(calendar).toHaveCount(0);
      await expect(dateTrigger).toBeFocused();
      await expect(dialog.getByLabel('Ausgewählter Liefertermin', { exact: true })).toHaveText('20.10.2026');
      await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
      await trigger.click();
      await withinViewport();
      await expect(note).toHaveValue('Entwurf bleibt beim Schließen der Zusatzansicht erhalten.');
      await testInfo.attach(`popover-${width}-${modal}-dark-large`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      await page.setViewportSize({ width: 320, height: 480 });
      await withinViewport();
      expect(await popup.evaluate(element => element.scrollHeight > element.clientHeight && getComputedStyle(element).overflowY === 'auto')).toBe(true);
      await popup.getByRole('button', { name: 'Notiz übernehmen', exact: true }).click();
      await expect(page.locator('#popover-probe')).toHaveAttribute('data-applied', '2');
      await expect(popup).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await dateTrigger.click();
      await expect(calendar).toBeVisible();
      await withinViewport(calendar);
      await calendar.getByRole('gridcell', { name: '21', exact: true }).click();
      await expect(calendar).toHaveCount(0);
      await expect(dateTrigger).toBeFocused();
      await expect(dialog.getByLabel('Ausgewählter Liefertermin', { exact: true })).toHaveText('21.10.2026');
      expect(runtimeErrors).toEqual([]);
    });
  }

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`native field layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: 800 }, hasTouch: touch, isMobile: touch });
      test('keeps native form fields readable in a narrow window', async ({ page }, testInfo) => {
        const runtimeErrors: string[] = [];
        page.on('pageerror', error => runtimeErrors.push(error.message));
        await mountNativeFieldProbe(page);
        const dialog = page.getByRole('dialog', { name: 'Belegeingaben prüfen', exact: true });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByLabel('Angebot gültig bis', { exact: true })).toHaveCSS('color-scheme', 'light');
        await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; });
        expect(await dialog.getByLabel('Angebot gültig bis', { exact: true }).evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(24);
        await page.evaluate(() => { document.documentElement.style.removeProperty('font-size'); });
        // Wide viewport, deliberately narrow actual work window: the field
        // layout must follow this card, not the viewport's md breakpoint.
        const group = dialog.getByRole('group', { name: 'Angebotskonditionen', exact: true });
        const grid = dialog.locator('[data-quote-condition-fields]');
        await expect(group).toBeVisible();
        expect(await grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/u).length)).toBe(1);
        for (const name of ['Angebot gültig bis', 'Zahlungsziel nach Rechnung in Tagen', 'Angebotsrabatt in Prozent']) {
          await expect(group.getByText(name, { exact: true })).toBeVisible();
          await expect(group.getByLabel(name, { exact: true })).toBeVisible();
        }
        await testInfo.attach(`native-fields-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        const quoteDate = group.getByLabel('Angebot gültig bis', { exact: true });
        await quoteDate.fill('2026-11-12');
        await expect(quoteDate).toHaveValue('2026-11-12');
        await group.getByLabel('Zahlungsziel nach Rechnung in Tagen', { exact: true }).fill('30');
        await group.getByLabel('Angebotsrabatt in Prozent', { exact: true }).fill('1,75');
        await expect(dialog.getByLabel('Angebotswerte der Probe')).toHaveText(JSON.stringify({ quoteValidUntil: '2026-11-12', paymentTermsDays: '30', discountPercent: '1,75' }));
        const date = dialog.getByLabel('Leistungsdatum der Probe', { exact: true });
        await date.fill('2027-01-01');
        expect(await date.evaluate((element: HTMLInputElement) => element.validity.rangeOverflow)).toBe(true);
        await date.fill('');
        expect(await date.evaluate((element: HTMLInputElement) => element.validity.valueMissing)).toBe(true);
        await date.fill('2026-10-21');
        expect(await date.evaluate((element: HTMLInputElement) => element.validity.valid)).toBe(true);
        await expect(dialog.getByLabel('Freigegebene Referenz der Probe')).not.toBeEditable();
        await expect(dialog.getByLabel('Gesperrtes Feld der Probe')).toBeDisabled();
        if (touch) {
          // Exercise the actual coarse-pointer minimum as well as enlarged
          // fonts; default 16px controls alone would not prove this rule.
          await page.evaluate(() => { document.documentElement.style.fontSize = '12px'; });
          for (const control of [quoteDate, dialog.getByLabel('Leistungsbeschreibung der Probe')]) {
            expect(await control.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
          }
        }
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        await quoteDate.scrollIntoViewIfNeeded();
        for (const control of await dialog.locator('input, textarea').all()) {
          const layout = await control.evaluate(element => {
            const bounds = element.getBoundingClientRect(), owner = element.closest('[role="dialog"]')!.getBoundingClientRect();
            return { font: Number.parseFloat(getComputedStyle(element).fontSize), height: bounds.height, left: bounds.left, right: bounds.right, ownerLeft: owner.left, ownerRight: owner.right };
          });
          expect(layout.font).toBeGreaterThanOrEqual(24);
          await expect(control).toHaveCSS('color-scheme', 'dark');
          expect(layout.left).toBeGreaterThanOrEqual(layout.ownerLeft - 1);
          expect(layout.right).toBeLessThanOrEqual(layout.ownerRight + 1);
          expect(layout.height).toBeGreaterThanOrEqual(44);
        }
        await testInfo.attach(`native-fields-${width}-${touch}-dark-large`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 });
        const textarea = dialog.getByLabel('Leistungsbeschreibung der Probe', { exact: true });
        await textarea.fill('Erste Zeile\nZweite Zeile mit projektbezogenem Langtext');
        await expect(textarea).toHaveValue('Erste Zeile\nZweite Zeile mit projektbezogenem Langtext');
        expect(await textarea.evaluate(element => element.scrollWidth <= element.clientWidth + 1 && getComputedStyle(element).resize === 'vertical')).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await expect(dialog).toBeVisible();
        expect(runtimeErrors).toEqual([]);
      });
    });
  }

  for (const [width, wide, touch] of [[1280, true, false], [1280, false, false], [900, false, false], [390, false, false], [320, false, false], [390, false, true]] as const) {
    test.describe(`invoice detail layout ${width}px wide=${wide} touch=${touch}`, () => {
      test.use({ viewport: { width, height: 800 }, hasTouch: touch, isMobile: touch });
      test('keeps invoice detail fields named, grouped and responsive', async ({ page }, testInfo) => {
        const runtimeErrors: string[] = [];
        page.on('pageerror', error => runtimeErrors.push(error.message));
        await mountInvoiceDetailProbe(page, wide);
        const dialog = page.getByRole('dialog', { name: 'Rechnungsdaten prüfen', exact: true });
        await expect(dialog).toBeVisible();
        const form = dialog.getByRole('group', { name: 'Rechnungspflichtangaben', exact: true });
        const host = page.locator('#invoice-detail-probe');
        await expect(form.locator('input, textarea')).toHaveCount(31);
        const initial = JSON.parse((await host.getAttribute('data-values'))!);
        for (const [name, count] of [['Ausstellerdaten', 9], ['Empfängerdaten', 9], ['Rechnungsdaten', 7], ['Leistung und Steuern', 6]] as const) {
          const group = form.getByRole('group', { name, exact: true });
          await expect(group.locator('input, textarea')).toHaveCount(count);
          const columns = await group.locator('[data-invoice-field-grid]').evaluate(element => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/u).length);
          if (wide) expect(columns).toBeGreaterThanOrEqual(2); else expect(columns).toBe(1);
        }
        const labels = await form.locator('input, textarea').evaluateAll(elements => elements.map(element => {
          const label = element.closest('label'), caption = label?.querySelector('span')?.textContent?.trim() ?? '';
          return { associated: label?.control === element, rendered: !!label?.getClientRects().length, caption, name: element.getAttribute('aria-label') ?? '' };
        }));
        for (const label of labels) {
          expect(label.associated).toBe(true); expect(label.rendered).toBe(true); expect(label.caption).not.toBe('');
          expect(label.name.toLocaleLowerCase('de-DE')).toContain(label.caption.toLocaleLowerCase('de-DE'));
        }
        await testInfo.attach(`invoice-fields-${width}-${wide}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        const changes = [
          ['Leistendes Unternehmen', 'supplierName', 'Werkstatt und Projektunterlagenverwaltung Nord GmbH'],
          ['Käuferreferenz oder Leitweg-ID', 'buyerReference', 'BEST-84 / Frau Beispiel'],
          ['Ausstellungsdatum', 'issueDate', '2026-11-12'],
          ['Rabatt oder Skonto in Prozent', 'discountPercent', '1,75'],
          ['Steuersatz', 'taxRate', '0'],
          ['Leistungsbeschreibung', 'serviceDescription', 'Fertigung nach Zeichnung\nProjektunterlagenfreigabeNordbaustelleWiederherstellungsprüfung'],
          ['Reverse-Charge-Hinweis', 'reverseChargeNote', 'Vom aufrufenden Formular gelieferter Prüftext'],
        ];
        for (const [name, field, value] of changes) {
          const input = form.getByLabel(name, { exact: true });
          await input.fill(value);
          await expect(input).toHaveValue(value);
          await expect(input).toBeFocused();
          initial[field] = value;
        }
        await expect(host).toHaveAttribute('data-changes', '7');
        expect(JSON.parse((await host.getAttribute('data-values'))!)).toEqual(initial);
        await dialog.getByRole('button', { name: 'Prüfhinweis einblenden', exact: true }).click();
        await expect(form.getByRole('alert')).toHaveText('Bitte Rechnungsdaten prüfen.');
        await expect(form).toHaveAttribute('aria-describedby', /invoice-probe-error/u);
        await dialog.getByRole('button', { name: 'Prüfhinweis ausblenden', exact: true }).click();
        await expect(form.getByRole('alert')).toHaveCount(0);
        await expect(host).toHaveAttribute('data-changes', '7');
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        for (const input of await form.locator('input:not([type="checkbox"]), textarea').all()) {
          const layout = await input.evaluate(element => {
            const bounds = element.getBoundingClientRect(), owner = element.closest('[role="dialog"]')!.getBoundingClientRect();
            return { font: Number.parseFloat(getComputedStyle(element).fontSize), left: bounds.left, right: bounds.right, ownerLeft: owner.left, ownerRight: owner.right };
          });
          expect(layout.font).toBeGreaterThanOrEqual(24);
          expect(layout.left).toBeGreaterThanOrEqual(layout.ownerLeft - 1);
          expect(layout.right).toBeLessThanOrEqual(layout.ownerRight + 1);
        }
        await form.getByRole('group', { name: 'Rechnungsdaten', exact: true }).evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
        await testInfo.attach(`invoice-fields-${width}-${wide}-${touch}-dark-dates`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 });
        const note = form.getByLabel('Reverse-Charge-Hinweis', { exact: true });
        await note.fill('Vom aufrufenden Formular gelieferter Prüftext · Ergänzung');
        await expect(note).toBeFocused();
        await expect(host).toHaveAttribute('data-changes', '8');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await expect(form.getByLabel('Leistungsbeschreibung')).toHaveValue(initial.serviceDescription);
        await expect(form.getByLabel('Ausstellungsdatum')).toHaveValue('2026-11-12');
        if (width === 320 || wide) {
          await form.getByRole('group', { name: 'Leistung und Steuern', exact: true }).evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
          await testInfo.attach(`invoice-fields-${width}-${wide}-${touch}-dark-service`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        }
        expect(runtimeErrors).toEqual([]);
      });
    });
  }

  for (const [width, wide, touch] of [[1280, true, false], [1280, false, false], [900, false, false], [390, false, false], [320, false, false], [390, false, true]] as const) {
    test.describe(`calculation input layout ${width}px wide=${wide} touch=${touch}`, () => {
      test.use({ viewport: { width, height: 800 }, hasTouch: touch, isMobile: touch });
      test('keeps calculation inputs readable and scoped without changing the reviewed draft on resize', async ({ page }, testInfo) => {
        const runtimeErrors: string[] = [];
        page.on('pageerror', error => runtimeErrors.push(error.message));
        const api = await mountCalculationInputProbe(page, wide);
        const dialog = page.getByRole('dialog', { name: 'Kalkulation prüfen', exact: true });
        await expect(dialog.getByText('0 historische Positionen dieser Firma geladen.')).toBeVisible();
        await expect(dialog.getByRole('combobox', { name: 'Kunde aus Firmendaten auswählen' }), JSON.stringify(api)).toHaveCount(1);
        const row = dialog.getByRole('region', { name: 'Kalkulationsposition 1', exact: true });
        for (const [name, count] of [['Firmenwerte', 4], ['Kosten und Verkaufspreis Position 1', 5]] as const) {
          const group = dialog.getByRole('group', { name, exact: true });
          await expect(group.locator('input')).toHaveCount(count);
          const columns = await group.locator('[data-calculation-field-grid]').evaluate(element => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/u).length);
          if (wide) expect(columns).toBeGreaterThanOrEqual(2); else expect(columns).toBe(1);
        }
        const inputs = [
          ['Positionsüberschrift 1', 'Geländer Nord'], ['Leistungsbeschreibung 1', 'Feuerverzinkt\nMontage nach Zeichnung'],
          ['Menge 1', '2,5'], ['Einheit 1', 'm²'],
          ['Material €/Einheit · 1', '25,50'], ['Arbeitsstunden/Einheit · 1', '1,75'], ['Geräte €/Einheit · 1', '12,50'],
          ['Fremdleistung €/Einheit · 1', '55,75'], ['Verkaufspreis direkt €/Einheit · 1', '185,5678'],
          ['Interner Lohnkostensatz €/h', '65,50'], ['Gemeinkosten %', '12,50'], ['Risiko %', '3,25'], ['Gewinnzuschlag auf Kosten %', '10,50'],
        ];
        for (const [name, value] of inputs) {
          const input = dialog.getByLabel(name, { exact: true });
          await input.fill(value); await expect(input).toHaveValue(value); await expect(input).toBeFocused();
          const label = await input.evaluate(element => {
            const label = element.closest('label');
            return { associated: label?.control === element, caption: label?.querySelector('span')?.textContent?.trim() ?? '' };
          });
          expect(label.associated).toBe(true); expect(label.caption).not.toBe('');
          expect(name.toLocaleLowerCase('de-DE')).toContain(label.caption.toLocaleLowerCase('de-DE'));
        }
        await dialog.getByLabel('Bauvorhaben', { exact: true }).fill('Werkhalle Nord');
        await dialog.getByRole('combobox', { name: 'Kunde aus Firmendaten auswählen' }).click();
        await page.getByRole('option', { name: 'KT-1 · Projektkunde Nord GmbH', exact: true }).click();
        const review = dialog.getByRole('checkbox'), save = dialog.getByRole('button', { name: 'Angebotsentwurf speichern', exact: true });
        await expect(save).toBeDisabled(); await review.check(); await expect(save).toBeEnabled();
        await expect(row.getByRole('button', { name: 'Position 1 entfernen' })).toBeDisabled();
        const recovery = () => page.evaluate(async () => {
          const { dialogDraftKey, readDialogDraft } = await import('/src/domain/dialogDraftFields.ts');
          return readDialogDraft(dialogDraftKey('calculation-layout-company', 'calculation-layout-user', 'form:calculation-assistant')!, sessionStorage);
        });
        const beforeResize = await recovery();
        expect(beforeResize).toMatchObject({ projectName: 'Werkhalle Nord', rates: { laborRate: '65,50' }, positions: [expect.objectContaining({ title: 'Geländer Nord', quantity: '2,5', costs: expect.objectContaining({ explicitUnitPrice: '185,5678' }) })] });
        expect(beforeResize).not.toHaveProperty('reviewed'); expect(beforeResize).not.toHaveProperty('customerId');
        if (wide) {
          await dialog.getByRole('group', { name: 'Firmenwerte', exact: true }).evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
          await testInfo.attach('calculation-fields-firm-rates-light', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        }
        await row.evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
        await testInfo.attach(`calculation-fields-${width}-${wide}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        for (const input of await dialog.locator('input:not([type=checkbox]), textarea').all()) {
          const layout = await input.evaluate(element => {
            const bounds = element.getBoundingClientRect(), owner = element.closest('[role=dialog]')!.getBoundingClientRect();
            return { font: Number.parseFloat(getComputedStyle(element).fontSize), left: bounds.left, right: bounds.right, ownerLeft: owner.left, ownerRight: owner.right };
          });
          expect(layout.font).toBeGreaterThanOrEqual(24);
          expect(layout.left).toBeGreaterThanOrEqual(layout.ownerLeft - 1); expect(layout.right).toBeLessThanOrEqual(layout.ownerRight + 1);
        }
        const costs = row.getByRole('group', { name: 'Kosten und Verkaufspreis Position 1', exact: true });
        await costs.evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
        await testInfo.attach(`calculation-fields-${width}-${wide}-${touch}-dark-costs`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 });
        for (const [name, value] of inputs) await expect(dialog.getByLabel(name, { exact: true })).toHaveValue(value);
        await expect(review).toBeChecked(); await expect(save).toBeEnabled();
        expect(await recovery()).toEqual(beforeResize);
        await dialog.getByLabel('Material €/Einheit · 1', { exact: true }).fill('30,50');
        await expect(review).not.toBeChecked(); await expect(save).toBeDisabled();
        if (wide) {
          await dialog.getByRole('region', { name: 'Prüfen und speichern', exact: true }).evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
          await testInfo.attach('calculation-fields-review-dark-small', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await expect(dialog.getByLabel('Leistungsbeschreibung 1')).toHaveValue('Feuerverzinkt\nMontage nach Zeichnung');
        expect(api.unexpected).toEqual([]);
        const host = page.locator('#calculation-layout-probe');
        expect(JSON.parse((await host.getAttribute('data-reads'))!).sort()).toEqual(['customers', 'history']);
        await expect(host).toHaveAttribute('data-writes', '0');
        expect(runtimeErrors).toEqual([]);
      });
    });
  }

  for (const [width, wide, touch] of [[1280, true, false], [1280, false, false], [900, false, false], [390, false, false], [320, false, false], [390, false, true]] as const) {
    test.describe(`customer detail layout ${width}px wide=${wide} touch=${touch}`, () => {
      test.use({ viewport: { width, height: 800 }, hasTouch: touch, isMobile: touch });
      test('keeps customer contact and address fields readable without changing raw input values on resize', async ({ page }, testInfo) => {
        const runtimeErrors: string[] = [];
        page.on('pageerror', error => runtimeErrors.push(error.message));
        await mountCustomerDetailProbe(page, wide);
        const dialog = page.getByRole('dialog', { name: 'Kundendaten prüfen', exact: true });
        const form = dialog.getByRole('group', { name: 'Kundendaten', exact: true }), host = page.locator('#customer-detail-probe');
        await expect(form).toBeVisible(); await expect(form.locator('input')).toHaveCount(6);
        for (const [name, count] of [['Kontakt', 2], ['Anschrift', 4]] as const) {
          const group = form.getByRole('group', { name, exact: true });
          await expect(group.locator('input')).toHaveCount(count);
          const columns = await group.locator('[data-customer-field-grid]').evaluate(element => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/u).length);
          if (wide) expect(columns).toBeGreaterThanOrEqual(2); else expect(columns).toBe(1);
        }
        const values = JSON.parse((await host.getAttribute('data-values'))!);
        const changes = [
          ['E-Mail für Kunde', 'customerEmail', 'kontakt+rechnung@example.test'], ['Telefon für Kunde', 'customerPhone', '+49 (0) 351 001234'],
          ['Straße und Hausnummer für Kunde', 'customerStreet', 'Werkstraße 42a'], ['Postleitzahl für Kunde', 'customerPostalCode', '01067'],
          ['Ort für Kunde', 'customerCity', 'Dresden'], ['ISO-Ländercode für Kunde', 'customerCountryCode', 'de'],
        ];
        for (const [name, field, value] of changes) {
          const input = form.getByLabel(name, { exact: true });
          await input.fill(value); await expect(input).toHaveValue(value); await expect(input).toBeFocused();
          const label = await input.evaluate(element => {
            const label = element.closest('label');
            return { associated: label?.control === element, caption: label?.querySelector('span')?.textContent?.trim() ?? '', type: (element as HTMLInputElement).type };
          });
          expect(label.associated).toBe(true); expect(label.caption).not.toBe(''); expect(label.type).toBe('text');
          expect(name.toLocaleLowerCase('de-DE')).toContain(label.caption.toLocaleLowerCase('de-DE'));
          values[field] = value;
        }
        await expect(host).toHaveAttribute('data-changes', '6');
        expect(JSON.parse((await host.getAttribute('data-values'))!)).toEqual(values);
        await form.evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
        await testInfo.attach(`customer-fields-${width}-${wide}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        for (const input of await form.locator('input').all()) {
          const layout = await input.evaluate(element => {
            const bounds = element.getBoundingClientRect(), owner = element.closest('[role=dialog]')!.getBoundingClientRect();
            return { font: Number.parseFloat(getComputedStyle(element).fontSize), left: bounds.left, right: bounds.right, ownerLeft: owner.left, ownerRight: owner.right };
          });
          expect(layout.font).toBeGreaterThanOrEqual(24);
          expect(layout.left).toBeGreaterThanOrEqual(layout.ownerLeft - 1); expect(layout.right).toBeLessThanOrEqual(layout.ownerRight + 1);
        }
        await form.getByRole('group', { name: 'Anschrift', exact: true }).evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
        await testInfo.attach(`customer-fields-${width}-${wide}-${touch}-dark-address`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 });
        await expect(host).toHaveAttribute('data-changes', '6');
        for (const [name, , value] of changes) await expect(form.getByLabel(name, { exact: true })).toHaveValue(value);
        await form.getByLabel('Postleitzahl für Kunde').fill('00123');
        await expect(host).toHaveAttribute('data-changes', '7');
        values.customerPostalCode = '00123';
        expect(JSON.parse((await host.getAttribute('data-values'))!)).toEqual(values);
        await expect(form.getByLabel('E-Mail für Kunde')).toHaveAttribute('inputmode', 'email');
        await expect(form.getByLabel('Telefon für Kunde')).toHaveAttribute('inputmode', 'tel');
        await expect(form.getByLabel('ISO-Ländercode für Kunde')).toHaveAttribute('maxlength', '2');
        if (wide || width === 320) {
          await form.getByRole('group', { name: 'Kontakt', exact: true }).evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
          await testInfo.attach(`customer-fields-${width}-${wide}-${touch}-dark-small-contact`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        expect(runtimeErrors).toEqual([]);
      });
    });
  }

  test('persists the six local customer detail values through save, reload and cancellation', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    await page.goto('/#/customers');
    const title = 'E2E Kundendaten Fensterprobe';
    await page.getByLabel('Kundenname eingeben', { exact: true }).fill(title);
    await page.getByRole('button', { name: 'Kunde anlegen', exact: true }).click();
    const edit = () => page.getByRole('button', { name: `Eintrag ${title} bearbeiten`, exact: true }).click();
    const values = [['E-Mail für Kunde', 'kontakt+rechnung@example.test'], ['Telefon für Kunde', '+49 (0) 351 001234'], ['Straße und Hausnummer für Kunde', 'Werkstraße 42a'], ['Postleitzahl für Kunde', '01067'], ['Ort für Kunde', 'Dresden'], ['ISO-Ländercode für Kunde', 'de']];
    await edit();
    const form = () => page.getByRole('group', { name: 'Kundendaten', exact: true });
    for (const [name, value] of values) await form().getByLabel(name, { exact: true }).fill(value);
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    const saved = await page.evaluate(title => {
      const store = JSON.parse(localStorage.getItem('bauplan_beta_store') || '{}');
      return store.customers.find((customer: { title: string }) => customer.title === title);
    }, title);
    expect(saved).toMatchObject({ customerEmail: 'kontakt+rechnung@example.test', customerPhone: '+49 (0) 351 001234', customerPostalAddress: { street: 'Werkstraße 42a', postalCode: '01067', city: 'Dresden', countryCode: 'DE' } });
    await page.reload(); await edit();
    for (const [name, value] of values) await expect(form().getByLabel(name, { exact: true })).toHaveValue(name === 'ISO-Ländercode für Kunde' ? 'DE' : value);
    await form().getByLabel('E-Mail für Kunde').fill('nicht-gespeichert@example.test');
    await page.getByRole('button', { name: 'Abbrechen', exact: true }).click();
    await page.reload(); await edit();
    await expect(form().getByLabel('E-Mail für Kunde')).toHaveValue('kontakt+rechnung@example.test');
    await expect(form().getByLabel('Postleitzahl für Kunde')).toHaveValue('01067');
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('bauplan_beta_store') || '{}').customers)).find((customer: { title: string }) => customer.title === title)).toEqual(saved);
  });

  for (const [width, wide, touch] of [[1280, true, false], [1280, false, false], [900, false, false], [390, false, false], [320, false, false], [390, false, true]] as const) {
    test.describe(`basic edit layout ${width}px wide=${wide} touch=${touch}`, () => {
      test.use({ viewport: { width, height: 800 }, hasTouch: touch, isMobile: touch });
      test('keeps labeled inputs, raw positions and wrapped save actions usable in a narrow owner', async ({ page }, testInfo) => {
        const runtimeErrors: string[] = []; page.on('pageerror', error => runtimeErrors.push(error.message));
        await mountBasicEditProbe(page, wide);
        const dialog = page.getByRole('dialog', { name: 'Eintrag prüfen', exact: true }), host = page.locator('#basic-edit-probe');
        const form = dialog.getByRole('group', { name: 'Eintrag bearbeiten', exact: true });
        await expect(form).toBeVisible();
        const errorContrast = () => form.getByRole('alert').evaluate(element => {
          const rgb = (color: string) => color.match(/[\d.]+/gu)!.map(Number);
          const luminance = (values: number[]) => values.slice(0, 3).map(value => { const channel = value / 255; return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4; }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
          let owner: Element | null = element;
          while (owner && (rgb(getComputedStyle(owner).backgroundColor)[3] ?? 1) < 1) owner = owner.parentElement;
          if (!owner) throw new Error('Kein deckender Hintergrund für den Prüfhinweis.');
          const foreground = luminance(rgb(getComputedStyle(element).color)), background = luminance(rgb(getComputedStyle(owner).backgroundColor));
          return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
        });
        expect(await errorContrast()).toBeGreaterThanOrEqual(4.5);
        const columns = await form.locator('[data-basic-field-grid]').evaluate(element => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/u).length);
        if (wide) expect(columns).toBeGreaterThanOrEqual(2); else expect(columns).toBe(1);
        const changes = [['Titel', 'title', '  Stahlgeländer Nord / Tor 3  '], ['Beschreibung', 'subtitle', 'Fertigung nach freigegebener Zeichnung'], ['Betrag', 'amount', '00185,5678'], ['Positionen', 'lineItemsText', 'Geländer; 12,5; 185,5678; m\nMontage; 2; 72,50; Std\nTransport; 1; 35,00; Psch']];
        for (const [caption, , value] of changes) {
          const input = form.getByLabel(`${caption} für Fensterprobe bearbeiten`, { exact: true });
          // Ensure each edit dispatches one actual controlled change, including the seeded amount.
          if (caption === 'Betrag') await input.fill('');
          await input.fill(value); await expect(input).toHaveValue(value); await expect(input).toBeFocused();
          expect(await input.evaluate(element => element.closest('label')?.control === element)).toBe(true);
          await expect(input.locator('..').locator('span')).toHaveText(caption);
        }
        await expect(host).toHaveAttribute('data-changes', '5');
        const values = Object.fromEntries(changes.map(([, field, value]) => [field, value]));
        expect(JSON.parse((await host.getAttribute('data-values'))!)).toEqual(values);
        await expect(form.getByLabel('Betrag für Fensterprobe bearbeiten')).toHaveAttribute('aria-describedby', 'basic-probe-error');
        await form.evaluate(element => element.scrollIntoView({ block: 'start', inline: 'nearest' }));
        await testInfo.attach(`basic-fields-${width}-${wide}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        expect(await errorContrast()).toBeGreaterThanOrEqual(4.5);
        const actions = form.getByRole('group', { name: 'Bearbeitung abschließen', exact: true });
        for (const input of await form.locator('input, textarea, button').all()) {
          const layout = await input.evaluate(element => {
            const bounds = element.getBoundingClientRect(), owner = element.closest('[role=dialog]')!.getBoundingClientRect();
            return { font: Number.parseFloat(getComputedStyle(element).fontSize), height: bounds.height, left: bounds.left, right: bounds.right, ownerLeft: owner.left, ownerRight: owner.right };
          });
          expect(layout.font).toBeGreaterThanOrEqual(21); expect(layout.height).toBeGreaterThanOrEqual(44);
          expect(layout.left).toBeGreaterThanOrEqual(layout.ownerLeft - 1); expect(layout.right).toBeLessThanOrEqual(layout.ownerRight + 1);
        }
        await actions.getByRole('button', { name: 'Speichern', exact: true }).click(); await expect(host).toHaveAttribute('data-saves', '1');
        await actions.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(host).toHaveAttribute('data-cancels', '1');
        await actions.evaluate(element => element.scrollIntoView({ block: 'end', inline: 'nearest' }));
        await testInfo.attach(`basic-fields-${width}-${wide}-${touch}-dark-actions`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 });
        await expect(host).toHaveAttribute('data-changes', '5');
        for (const [caption, , value] of changes) await expect(form.getByLabel(`${caption} für Fensterprobe bearbeiten`)).toHaveValue(value);
        await expect(form.getByLabel('Betrag für Fensterprobe bearbeiten')).toHaveAttribute('inputmode', 'decimal');
        await form.getByLabel('Titel für Fensterprobe bearbeiten').press('Enter'); await expect(host).toHaveAttribute('data-saves', '2');
        if (wide || width === 320) {
          await actions.getByRole('button', { name: 'Speichern', exact: true }).scrollIntoViewIfNeeded();
          await testInfo.attach(`basic-fields-${width}-${wide}-${touch}-dark-small-actions`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        expect(runtimeErrors).toEqual([]);
      });
    });
  }

  test('persists local basic edits including cents through validation, save, reload and cancellation', async ({ page }, testInfo) => {
    await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    await page.goto('/#/projects');
    const original = 'E2E Eintragsbearbeitung', title = `${original} geändert`;
    await page.getByLabel('Projektname eingeben', { exact: true }).fill(original);
    await page.getByLabel('Kunde für neues Projekt auswählen', { exact: true }).selectOption({ label: 'KND-001 · Familie Müller' });
    await page.getByRole('button', { name: 'Projekt anlegen', exact: true }).click();
    await page.getByRole('button', { name: `Eintrag ${original} bearbeiten`, exact: true }).click();
    const field = (caption: string, name = original) => page.getByLabel(`${caption} für ${name} bearbeiten`, { exact: true });
    await field('Titel').fill(title); await field('Beschreibung').fill('Werkstatt und Montage'); await field('Betrag').fill('abc');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect(field('Betrag')).toHaveAttribute('aria-invalid', 'true'); await expect(field('Betrag')).toHaveAttribute('aria-describedby', /amount-error/u);
    await field('Betrag').fill('1.250,50'); await field('Betrag').press('Enter');
    const record = () => page.evaluate(title => JSON.parse(localStorage.getItem('bauplan_beta_store') || '{}').projects.find((project: { title: string }) => project.title === title), title);
    expect(await record()).toMatchObject({ title, subtitle: 'Werkstatt und Montage', amount: 1250.5 });
    await page.reload(); await page.getByRole('button', { name: `Eintrag ${title} bearbeiten`, exact: true }).click();
    await expect(field('Betrag', title)).toHaveValue('1250.5');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    expect((await record()).amount).toBe(1250.5);
    await page.getByRole('button', { name: `Eintrag ${title} bearbeiten`, exact: true }).click();
    await page.setViewportSize({ width: 900, height: 700 });
    const form = page.getByRole('group', { name: 'Eintrag bearbeiten', exact: true });
    await form.scrollIntoViewIfNeeded();
    await testInfo.attach('basic-fields-real-project-window', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await page.setViewportSize({ width: 320, height: 640 });
    await form.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await testInfo.attach('basic-fields-real-project-small', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await field('Beschreibung', title).fill('Nicht übernehmen'); await field('Beschreibung', title).press('Escape');
    await page.reload();
    expect(await record()).toMatchObject({ title, subtitle: 'Werkstatt und Montage', amount: 1250.5 });
  });

  for (const width of [1280, 900, 390, 320]) {
    test.describe(`cent display layout ${width}px`, () => {
      test.use({ viewport: { width, height: 850 } });
      test('shows actual cents and zero money in lists and management figures without changing stored values', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        await seedCentDisplayWorkspace(page);
        await page.goto('/#/projects');
        const project = page.getByLabel('Eintrag Centprojekt', { exact: true });
        await expect(project.getByText('1.234.567,89 €', { exact: true })).toBeVisible();
        await expect(page.getByLabel('Eintrag Nullprojekt', { exact: true }).getByText('0,00 €', { exact: true })).toBeVisible();
        await project.scrollIntoViewIfNeeded();
        await testInfo.attach(`cent-display-${width}-project-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.goto('/#/quotes');
        const quote = page.getByLabel('Eintrag Centangebot', { exact: true });
        await expect(quote.getByText('1.188,07 €', { exact: true })).toBeVisible();
        await expect(quote.getByText('Cent-Montage - 2,5 m x 500,24 EUR', { exact: true })).toBeVisible();
        await expect(quote).toContainText('Rabattbetrag: 62,53 €');
        await page.goto('/#/invoices');
        const invoice = page.getByLabel('Eintrag Centrechnung', { exact: true });
        await expect(invoice.getByText('119,01 €', { exact: true })).toBeVisible();
        await expect(invoice).toContainText('Skontobetrag: 2,38 €'); await expect(invoice).toContainText('116,63 €');
        await page.goto('/#/dashboard');
        const executive = page.locator('section[aria-labelledby="executive-dashboard-title"]');
        const orderIntake = executive.locator('p').filter({ hasText: /^Auftragseingang$/u }).locator('..');
        await expect(orderIntake.getByText('1.234.567,89 €', { exact: true })).toBeVisible();
        const month = page.getByRole('table', { name: 'Monatliche Auftrags- und Kapazitätsübersicht', exact: true });
        await expect(month.getByRole('cell', { name: '1.234.567,89 €', exact: true }).first()).toBeVisible();
        const metrics = page.locator('section').filter({ has: page.getByText('Geplante Termine', { exact: true }) }).first();
        await expect(metrics.getByText('119,01 €', { exact: true })).toBeVisible();
        await expect(metrics.getByText('2', { exact: true })).toBeVisible();
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        await orderIntake.scrollIntoViewIfNeeded();
        const metricLayout = await orderIntake.evaluate(element => ({ width: element.clientWidth, scroll: element.scrollWidth }));
        expect(metricLayout.scroll).toBeLessThanOrEqual(metricLayout.width + 1);
        const yearCaption = await executive.getByRole('combobox', { name: 'Geschäftsjahr', exact: true }).evaluate(element => {
          const label = element.closest('label')!, range = document.createRange();
          range.selectNodeContents(label.firstChild!);
          return { height: range.getBoundingClientRect().height, lineHeight: Number.parseFloat(getComputedStyle(label).lineHeight) };
        });
        expect(yearCaption.height).toBeLessThanOrEqual(yearCaption.lineHeight + 1);
        await testInfo.attach(`cent-display-${width}-management-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        const overflow = await page.evaluate(() => ({
          page: document.documentElement.scrollWidth, viewport: innerWidth,
          visible: [...document.querySelectorAll<HTMLElement>('main *')].filter(element => element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).overflowX === 'visible').map(element => ({ tag: element.tagName, class: element.className, width: element.clientWidth, scroll: element.scrollWidth, text: element.textContent?.slice(0, 50) })).slice(-20),
        }));
        expect(overflow.page, JSON.stringify(overflow)).toBeLessThanOrEqual(overflow.viewport + 1);
        const saved = await page.evaluate(() => {
          const store = JSON.parse(localStorage.getItem('bauplan_beta_store') || '{}');
          return { projects: store.projects.map((item: { amount: number }) => item.amount), quote: [store.quotes[0].amount, store.quotes[0].lineItems[0].quantity, store.quotes[0].lineItems[0].unitPrice], invoice: store.invoices[0].amount };
        });
        expect(saved).toEqual({ projects: [1234567.89, 0], quote: [1250.6, 2.5, 500.24], invoice: 100.01 });
        expect(errors).toEqual([]);
      });
    });
  }

  test('keeps cents in local quote and invoice print previews while quantities and input precision stay unchanged', async ({ page }, testInfo) => {
    await seedCentDisplayWorkspace(page);
    for (const [route, title, unitPrice, total] of [['quotes', 'Centangebot', '500,24 €', '1.188,07 €'], ['invoices', 'Centrechnung', '100,01 €', '119,01 €']]) {
      await page.goto(`/#/${route}`);
      const popup = page.waitForEvent('popup');
      await page.getByRole('button', { name: `Eintrag ${title} Druckansicht öffnen`, exact: true }).click();
      const preview = await popup; await preview.waitForLoadState('domcontentloaded');
      await expect(preview.getByRole('cell', { name: unitPrice, exact: true }).first()).toBeVisible();
      await expect(preview.getByText(total, { exact: true }).first()).toBeVisible();
      if (route === 'quotes') {
        await expect(preview.getByRole('cell', { name: '2.5', exact: true })).toBeVisible();
        await expect(preview.getByRole('cell', { name: '1.250,60 €', exact: true })).toBeVisible();
        await expect(preview.getByText('62,53 €', { exact: true })).toBeVisible();
      } else {
        await expect(preview.getByText('19,00 €', { exact: true })).toBeVisible();
        await expect(preview.getByText('2,38 €', { exact: true })).toBeVisible();
        await expect(preview.getByText('116,63 €', { exact: true })).toBeVisible();
      }
      await testInfo.attach(`cent-display-${route}-print`, { body: await preview.screenshot({ animations: 'disabled', fullPage: true }), contentType: 'image/png' });
      await preview.close();
    }
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`confirmation creation close layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: 850 }, hasTouch: touch, isMobile: touch });
      test('keeps edited confirmation fields through rejected footer, header and Escape closure', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = await mountConfirmationCreationProbe(page), host = page.locator('#confirmation-creation-probe');
        const dialog = page.getByRole('dialog', { name: 'Kunden-Auftragsbestätigung aus Angebot', exact: true });
        const order = dialog.getByRole('textbox', { name: 'Bestellnummer des Kunden (optional)', exact: true });
        await expect(order).toBeVisible(); await dialog.getByRole('checkbox').check();
        const changes = [['Belegdatum', '2026-12-01'], ['Liefer-/Leistungstermin (optional)', '2026-12-12'], ['Bestellnummer des Kunden (optional)', 'PO-00123'], ['Ihr Zeichen / Ansprechpartner (optional)', 'Bauleitung König'], ['Zahlungsbedingungen', '14 Tage netto\nMit Kunden abgestimmt'], ['Lieferbedingungen', 'Lieferung an Tor 3']];
        const field = (name: string) => name.endsWith('bedingungen') ? dialog.getByRole('textbox', { name, exact: true }) : dialog.getByLabel(name, { exact: true });
        for (const [name, value] of changes) { await field(name).fill(value); await expect(field(name)).toHaveValue(value); }
        await expect(dialog.getByRole('checkbox')).not.toBeChecked();
        await expect(dialog.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true })).toBeDisabled();
        let prompts = 0;
        const rejectClose = () => page.once('dialog', async prompt => { prompts += 1; expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); });
        rejectClose(); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
        await expect(order).toHaveValue('PO-00123'); await expect(host).toHaveAttribute('data-closed', '0');
        rejectClose(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click();
        rejectClose(); await page.keyboard.press('Escape');
        expect(prompts).toBe(3); await expect(dialog).toBeVisible();
        await order.scrollIntoViewIfNeeded();
        await testInfo.attach(`confirmation-create-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        for (const field of await dialog.locator('input:not([type="checkbox"]), textarea, select').all()) {
          const bounds = await field.evaluate(element => { const rect = element.getBoundingClientRect(), owner = element.closest('[role="dialog"]')!.getBoundingClientRect(); return { left: rect.left, right: rect.right, ownerLeft: owner.left, ownerRight: owner.right }; });
          expect(bounds.left).toBeGreaterThanOrEqual(bounds.ownerLeft - 1); expect(bounds.right).toBeLessThanOrEqual(bounds.ownerRight + 1);
        }
        await dialog.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true }).scrollIntoViewIfNeeded();
        await testInfo.attach(`confirmation-create-${width}-${touch}-dark-footer`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 });
        for (const [name, value] of changes) await expect(field(name)).toHaveValue(value);
        await expect(host).toHaveAttribute('data-writes', '0'); await expect(host).toHaveAttribute('data-invoice-writes', '0');
        expect(JSON.parse((await host.getAttribute('data-reads'))!).sort()).toEqual(['confirmations', 'quote']);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); });
        await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
        await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1');
        expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('locks confirmation closure while creating and closes without discard warning after acknowledgement', async ({ page }, testInfo) => {
    const api = await mountConfirmationCreationProbe(page, true), host = page.locator('#confirmation-creation-probe');
    const dialog = page.getByRole('dialog', { name: 'Kunden-Auftragsbestätigung aus Angebot', exact: true });
    await dialog.getByRole('textbox', { name: 'Bestellnummer des Kunden (optional)', exact: true }).fill(' PO-00123 ');
    await dialog.getByRole('checkbox').check(); await dialog.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true }).click();
    await expect(host).toHaveAttribute('data-writes', '1');
    await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); });
    await page.keyboard.press('Escape'); await expect(dialog).toBeVisible(); await expect(host).toHaveAttribute('data-closed', '0');
    await testInfo.attach('confirmation-create-pending', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const requests = JSON.parse((await host.getAttribute('data-requests'))!);
    expect(requests).toHaveLength(1); expect(requests[0]).toMatchObject({ quoteId: 'quote-probe', expectedQuoteUpdatedAt: '2026-10-22T10:00:00.000Z', customerOrderNumber: 'PO-00123', confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION' });
    expect(requests[0]).not.toHaveProperty('positions'); expect(requests[0]).not.toHaveProperty('amount');
    await host.evaluate(element => element.dispatchEvent(new Event('confirmation-probe-acknowledge')));
    await expect(dialog.getByRole('status')).toContainText('AB-PROBE-1 ist zentral gespeichert');
    await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1');
    await expect(host).toHaveAttribute('data-writes', '1'); await expect(host).toHaveAttribute('data-invoice-writes', '0');
    expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch, choice] of [[1280, false, 'restore'], [900, false, 'discard'], [390, false, 'restore'], [320, false, 'discard'], [390, true, 'restore']] as const) {
    test.describe(`quote recovery choice layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: 850 }, hasTouch: touch, isMobile: touch });
      test(`keeps the pending draft unchanged until explicit ${choice}`, async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = await mountQuoteRecoveryProbe(page), saved = await leaveQuoteRecovery(page), host = page.locator('#quote-recovery-probe');
        expect(Object.keys(saved)).toHaveLength(1); await host.getByRole('button', { name: 'Angebotsentwurf erneut öffnen' }).click();
        const dialog = page.getByRole('dialog', { name: 'ANG-RECOVERY – Entwurf bearbeiten', exact: true });
        const restore = dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }), discard = dialog.getByRole('button', { name: 'Zwischenentwurf verwerfen', exact: true });
        await expect(restore).toBeVisible(); await expect(discard).toBeEnabled();
        for (const field of await dialog.locator('input, textarea, select').all()) await expect(field).toBeDisabled();
        for (const name of ['Position hinzufügen', 'Aktionen für Position 1']) await expect(dialog.getByRole('button', { name, exact: true })).toBeDisabled();
        await expect(dialog.getByRole('button', { name: 'Änderungen speichern', exact: true })).toHaveCount(0); await expect(dialog.getByLabel('Angebotssumme Vorschau', { exact: true })).toHaveCount(0);
        await expect(dialog.getByRole('textbox', { name: 'Bauvorhaben', exact: true })).toHaveValue('Zentral gespeicherte Halle');
        await restore.focus(); await page.keyboard.press('Tab'); await expect(discard).toBeFocused();
        expect(await page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))).toEqual(saved);
        await testInfo.attach(`quote-recovery-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        await restore.scrollIntoViewIfNeeded();
        for (const button of [restore, discard, dialog.getByRole('button', { name: 'Schließen', exact: true })]) {
          const bounds = await button.evaluate(element => { const rect = element.getBoundingClientRect(), owner = element.closest('[role="dialog"]')!.getBoundingClientRect(); return { left: rect.left, right: rect.right, ownerLeft: owner.left, ownerRight: owner.right, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }; });
          expect(bounds.left).toBeGreaterThanOrEqual(bounds.ownerLeft - 1); expect(bounds.right).toBeLessThanOrEqual(bounds.ownerRight + 1); expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth + 1);
        }
        await testInfo.attach(`quote-recovery-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        expect(await page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))).toEqual(saved);
        if (width === 320) { await discard.scrollIntoViewIfNeeded(); await testInfo.attach('quote-recovery-320-compact', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); }
        await (choice === 'restore' ? restore : discard).click();
        await expect(dialog.getByRole('textbox', { name: 'Bauvorhaben', exact: true })).toBeEnabled();
        await expect(dialog.getByRole('textbox', { name: 'Bauvorhaben', exact: true })).toHaveValue(choice === 'restore' ? 'Nicht verlieren: Baustelle Nord' : 'Zentral gespeicherte Halle');
        await expect(dialog.getByRole('textbox', { name: 'Basispreis 1', exact: true })).toHaveValue(choice === 'restore' ? '125,5678' : '100');
        if (choice === 'restore') await expect(dialog.getByRole('textbox', { name: 'Prozent 1', exact: true })).toHaveValue('12,50');
        else expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
        await expect(host).toHaveAttribute('data-writes', '0'); await expect(host).toHaveAttribute('data-saved', '0'); await expect(host).toHaveAttribute('data-reads', '2');
        expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('keeps stale quote recovery protected until explicit discard', async ({ page }, testInfo) => {
    const api = await mountQuoteRecoveryProbe(page), saved = await leaveQuoteRecovery(page), host = page.locator('#quote-recovery-probe');
    await host.evaluate(element => element.dispatchEvent(new Event('quote-recovery-stale')));
    await host.getByRole('button', { name: 'Angebotsentwurf erneut öffnen' }).click();
    const dialog = page.getByRole('dialog', { name: 'ANG-RECOVERY – Entwurf bearbeiten', exact: true });
    await dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('ausdrücklich verwerfen');
    await expect(dialog.getByRole('textbox', { name: 'Bauvorhaben', exact: true })).toBeDisabled();
    await expect(dialog.getByRole('textbox', { name: 'Bauvorhaben', exact: true })).toHaveValue('Neuer zentral gespeicherter Stand');
    expect(await page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))).toEqual(saved);
    await testInfo.attach('quote-recovery-stale', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.getByRole('button', { name: 'Zwischenentwurf verwerfen', exact: true }).click();
    await expect(dialog.getByRole('textbox', { name: 'Bauvorhaben', exact: true })).toBeEnabled();
    await expect(dialog.getByRole('textbox', { name: 'Bauvorhaben', exact: true })).toHaveValue('Neuer zentral gespeicherter Stand');
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); await expect(host).toHaveAttribute('data-writes', '0'); expect(api.unexpected).toEqual([]);
  });

  test('saves restored quote recovery only after deliberate action and confirmed acknowledgement', async ({ page }, testInfo) => {
    const api = await mountQuoteRecoveryProbe(page, true); await leaveQuoteRecovery(page); const host = page.locator('#quote-recovery-probe');
    await host.getByRole('button', { name: 'Angebotsentwurf erneut öffnen' }).click();
    const dialog = page.getByRole('dialog', { name: 'ANG-RECOVERY – Entwurf bearbeiten', exact: true });
    await dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click();
    await expect(host).toHaveAttribute('data-writes', '0'); await dialog.getByRole('button', { name: 'Änderungen speichern', exact: true }).click();
    await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByRole('button', { name: 'Abbrechen', exact: true })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); await page.keyboard.press('Escape'); await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(1);
    const requests = JSON.parse((await host.getAttribute('data-requests'))!); expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ id: 'quote-recovery', input: { expectedUpdatedAt: '2026-10-23T08:00:00.000Z', projectName: 'Nicht verlieren: Baustelle Nord', positions: [{ id: 'position-original', unitPrice: 109.8718, total: 219.74, priceAdjustment: { type: 'discount', baseUnitPrice: 125.5678, percent: 12.5 } }] } });
    expect(requests[0].input).not.toHaveProperty('customerId'); expect(requests[0].input).not.toHaveProperty('status');
    await testInfo.attach('quote-recovery-save-pending', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await host.evaluate(element => element.dispatchEvent(new Event('quote-recovery-acknowledge')));
    await expect(host).toHaveAttribute('data-saved', '1'); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-writes', '1');
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch, choice] of [[1280, false, 'restore'], [900, false, 'discard'], [390, false, 'restore'], [320, false, 'discard'], [390, true, 'restore']] as const) {
    test.describe(`revision recovery choice layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: 850 }, hasTouch: touch, isMobile: touch });
      test(`protects the original revision recovery until explicit ${choice}`, async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = await mountRevisionRecoveryProbe(page), saved = await leaveRevisionRecovery(page), host = page.locator('#revision-recovery-probe');
        expect(Object.keys(saved)).toHaveLength(1); await host.getByRole('button', { name: 'Revision erneut öffnen' }).click();
        const dialog = page.getByRole('dialog', { name: 'Neue Angebotsrevision', exact: true }), reason = dialog.getByRole('textbox', { name: 'Änderungsgrund', exact: true });
        const restore = dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }), discard = dialog.getByRole('button', { name: 'Zwischenentwurf verwerfen', exact: true });
        await expect(restore).toBeVisible(); await expect(reason).toBeDisabled(); await expect(reason).toHaveValue('');
        await expect(dialog.getByRole('button', { name: 'Revision anlegen', exact: true })).toHaveCount(0);
        await restore.focus(); await page.keyboard.press('Tab'); await expect(discard).toBeFocused();
        expect(await page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))).toEqual(saved);
        await testInfo.attach(`revision-recovery-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        await restore.scrollIntoViewIfNeeded();
        for (const button of [restore, discard, dialog.getByRole('button', { name: 'Schließen', exact: true })]) {
          const bounds = await button.evaluate(element => { const rect = element.getBoundingClientRect(), owner = element.closest('[role="dialog"]')!.getBoundingClientRect(); return { left: rect.left, right: rect.right, ownerLeft: owner.left, ownerRight: owner.right, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }; });
          expect(bounds.left).toBeGreaterThanOrEqual(bounds.ownerLeft - 1); expect(bounds.right).toBeLessThanOrEqual(bounds.ownerRight + 1); expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth + 1);
        }
        await testInfo.attach(`revision-recovery-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); expect(await page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))).toEqual(saved);
        if (width === 320) { await discard.scrollIntoViewIfNeeded(); await testInfo.attach('revision-recovery-320-compact', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); }
        await (choice === 'restore' ? restore : discard).click(); await expect(reason).toBeEnabled(); await expect(reason).toHaveValue(choice === 'restore' ? 'Kundenwunsch: Geländer verlängern' : '');
        if (choice === 'discard') expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
        await expect(host).toHaveAttribute('data-writes', '0'); await expect(host).toHaveAttribute('data-created', '0'); await expect(host).toHaveAttribute('data-reads', '2');
        expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('replays restored revision recovery with the identical request after a read-only central check', async ({ page }, testInfo) => {
    const api = await mountRevisionRecoveryProbe(page, 'uncertain'); await leaveRevisionRecovery(page, true); const host = page.locator('#revision-recovery-probe');
    const original = JSON.parse((await host.getAttribute('data-requests'))!)[0]; await host.getByRole('button', { name: 'Revision erneut öffnen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Neue Angebotsrevision', exact: true }), reason = dialog.getByRole('textbox', { name: 'Änderungsgrund', exact: true });
    await dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click(); await expect(reason).toBeDisabled(); await expect(reason).toHaveValue('Kundenwunsch: Geländer verlängern');
    await expect(host).toHaveAttribute('data-writes', '1'); await dialog.getByRole('button', { name: 'Zentralen Stand prüfen', exact: true }).click(); await expect(dialog.getByText(/keine Revision gefunden/)).toBeVisible();
    await expect(host).toHaveAttribute('data-reads', '3'); await expect(host).toHaveAttribute('data-writes', '1'); await dialog.getByRole('button', { name: 'Erneut bestätigen', exact: true }).click();
    await expect(host).toHaveAttribute('data-writes', '2');
    expect(JSON.parse((await host.getAttribute('data-requests'))!)[1]).toEqual(original);
    expect(Object.keys(original.input).sort()).toEqual(['confirmation', 'expectedUpdatedAt', 'idempotencyKey', 'reason']);
    await expect(dialog.getByRole('button', { name: 'Abbrechen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape'); await expect(dialog).toBeVisible(); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(1);
    await testInfo.attach('revision-recovery-pending-replay', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await host.evaluate(element => element.dispatchEvent(new Event('revision-recovery-acknowledge')));
    await expect(host).toHaveAttribute('data-created', '1'); await expect(host).toHaveAttribute('data-target', 'revision-created'); await expect(dialog).not.toBeVisible(); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
  });

  test('opens an existing revision from restored recovery without another creation', async ({ page }, testInfo) => {
    const api = await mountRevisionRecoveryProbe(page, 'existing'); await leaveRevisionRecovery(page, true); const host = page.locator('#revision-recovery-probe');
    await host.getByRole('button', { name: 'Revision erneut öffnen' }).click(); const dialog = page.getByRole('dialog', { name: 'Neue Angebotsrevision', exact: true });
    await dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click();
    await host.evaluate(element => element.dispatchEvent(new Event('revision-recovery-existing'))); await dialog.getByRole('button', { name: 'Zentralen Stand prüfen', exact: true }).click();
    const existing = dialog.getByRole('button', { name: 'Vorhandene Revision öffnen', exact: true }); await expect(existing).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Erneut bestätigen', exact: true })).toBeDisabled();
    await page.setViewportSize({ width: 320, height: 850 }); await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await existing.scrollIntoViewIfNeeded();
    expect(await existing.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await testInfo.attach('revision-recovery-existing', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await existing.click(); await expect(host).toHaveAttribute('data-target', 'revision-existing'); await expect(host).toHaveAttribute('data-created', '1'); await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog).not.toBeVisible(); expect(api.unexpected).toEqual([]);
  });

  test('does not restore a revision recovery over a newer original version', async ({ page }, testInfo) => {
    const api = await mountRevisionRecoveryProbe(page), saved = await leaveRevisionRecovery(page), host = page.locator('#revision-recovery-probe');
    await host.evaluate(element => element.dispatchEvent(new Event('revision-recovery-stale'))); await host.getByRole('button', { name: 'Revision erneut öffnen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Neue Angebotsrevision', exact: true }), reason = dialog.getByRole('textbox', { name: 'Änderungsgrund', exact: true });
    await dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click(); await expect(dialog.getByRole('alert')).toContainText('nicht wiederherstellbar'); await expect(reason).toBeDisabled();
    expect(await page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))).toEqual(saved);
    await testInfo.attach('revision-recovery-stale', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.getByRole('button', { name: 'Zwischenentwurf verwerfen', exact: true }).click(); await expect(reason).toBeEnabled(); await expect(reason).toHaveValue('');
    await expect(host).toHaveAttribute('data-writes', '0'); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch, response] of [[1280, false, 'network'], [900, false, 'version_conflict'], [390, false, 'network'], [320, false, 'document_inbox_already_linked'], [390, true, 'network']] as const) {
    test.describe(`inbox failed conversion layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: 850 }, hasTouch: touch, isMobile: touch });
      test('retains review evidence through rejected close paths without persisting or retrying', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountInboxConversionProbe(page, 'evidence', response), host = page.locator('#inbox-conversion-probe');
        const dialog = page.getByRole('dialog', { name: 'Erkannte Rechnungsdaten · Stahlbauteile-Nord.pdf', exact: true }), evidence = dialog.getByRole('textbox', { name: 'Nachweis für § 13b', exact: true });
        const original = ' Geprüfter Nachweis · Baustelle Nord ';
        await evidence.fill(original); await dialog.getByRole('checkbox').check(); await dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true }).click();
        await expect(dialog.getByRole('alert')).toContainText('nicht automatisch zwischengespeichert'); await expect(evidence).toBeEnabled(); await expect(evidence).toHaveJSProperty('readOnly', true); await expect(evidence).toHaveValue(original);
        await expect(dialog.getByRole('checkbox')).toBeChecked(); await expect(dialog.getByRole('checkbox')).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true })).toHaveCount(0);
        await evidence.focus(); await page.keyboard.press('Control+A');
        expect(await evidence.evaluate(element => { const input = element as HTMLInputElement; return [input.selectionStart, input.selectionEnd]; })).toEqual([0, original.length]);
        await evidence.press('Delete'); await expect(evidence).toHaveValue(original);
        let prompts = 0; const rejectClose = () => page.once('dialog', async prompt => { prompts += 1; expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); });
        rejectClose(); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
        rejectClose(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click();
        rejectClose(); await page.keyboard.press('Escape'); expect(prompts).toBe(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(evidence).toHaveValue(original);
        await evidence.scrollIntoViewIfNeeded(); await testInfo.attach(`inbox-failure-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await dialog.getByRole('alert').scrollIntoViewIfNeeded();
        const bounds = await evidence.evaluate(element => { const rect = element.getBoundingClientRect(), owner = element.closest('[role="dialog"]')!.getBoundingClientRect(); return { left: rect.left, right: rect.right, ownerLeft: owner.left, ownerRight: owner.right }; });
        expect(bounds.left).toBeGreaterThanOrEqual(bounds.ownerLeft - 1); expect(bounds.right).toBeLessThanOrEqual(bounds.ownerRight + 1);
        await testInfo.attach(`inbox-failure-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 }); await expect(evidence).toHaveValue(original); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        if (width === 320) { await dialog.getByRole('alert').scrollIntoViewIfNeeded(); await testInfo.attach('inbox-failure-320-compact', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); }
        const requests = JSON.parse((await host.getAttribute('data-requests'))!); expect(requests).toHaveLength(1); expect(requests[0]).toMatchObject({ id: 'inbox-review', input: { expectedOrderVersions: [{ orderId: 'order-nord', version: 7 }], taxTreatment: 'REVERSE_CHARGE_13B', taxEvidence: original.trim(), reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B', confirmation: 'CREATE_SUPPLIER_INVOICE_FROM_INBOX' } });
        expect(requests[0].input).not.toHaveProperty('netAmount'); await expect(host).toHaveAttribute('data-created', '0'); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
        page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
        await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1'); expect(JSON.parse((await host.getAttribute('data-reads'))!).sort()).toEqual(['extraction', 'proposal']); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('retains failed inbox cost allocations without allowing another conversion', async ({ page }, testInfo) => {
    const api = await mountInboxConversionProbe(page, 'allocation'), host = page.locator('#inbox-conversion-probe'), dialog = page.getByRole('dialog', { name: 'Erkannte Rechnungsdaten · Stahlbauteile-Nord.pdf', exact: true });
    const radios = dialog.getByRole('radio'); await expect(radios).toHaveCount(2); await expect(radios.first()).not.toBeChecked(); await radios.first().check(); await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true }).click(); await expect(dialog.getByRole('alert')).toContainText('Übernahme nicht bestätigt'); await expect(radios.first()).toBeChecked(); await expect(radios.first()).toBeDisabled(); await expect(radios.last()).toBeDisabled();
    await expect(dialog.getByRole('checkbox')).toBeChecked(); await expect(dialog.getByRole('checkbox')).toBeDisabled();
    page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    await expect(host).toHaveAttribute('data-closed', '0'); await expect(dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true })).toHaveCount(0);
    const requests = JSON.parse((await host.getAttribute('data-requests'))!); expect(requests).toHaveLength(1); expect(requests[0].input).toMatchObject({ expectedOrderVersions: [{ orderId: 'order-nord', version: 7 }, { orderId: 'order-sued', version: 9 }], ancillaryCostSelections: [{ invoiceLineNumber: 2, allocationMethod: 'EQUAL_ORDERS' }], ancillaryCostConfirmation: 'CONFIRM_ANCILLARY_COST_ALLOCATIONS', taxTreatment: 'STANDARD' });
    await dialog.getByRole('region', { name: 'Nebenkosten verteilen', exact: true }).scrollIntoViewIfNeeded(); await testInfo.attach('inbox-failure-allocation', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); await expect(host).toHaveAttribute('data-created', '0'); expect(api.unexpected).toEqual([]);
  });

  test('closes reviewed inbox evidence only after the controlled conversion acknowledgement', async ({ page }, testInfo) => {
    const api = await mountInboxConversionProbe(page, 'evidence', 'success'), host = page.locator('#inbox-conversion-probe'), dialog = page.getByRole('dialog', { name: 'Erkannte Rechnungsdaten · Stahlbauteile-Nord.pdf', exact: true });
    await dialog.getByRole('textbox', { name: 'Nachweis für § 13b', exact: true }).fill('Geprüfter Nachweis'); await dialog.getByRole('checkbox').check(); await dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true }).click();
    await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    await expect(dialog.getByRole('textbox', { name: 'Nachweis für § 13b', exact: true })).toBeDisabled(); await page.keyboard.press('Escape'); await expect(dialog).toBeVisible(); await expect(host).toHaveAttribute('data-created', '0');
    await testInfo.attach('inbox-conversion-pending', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await host.evaluate(element => element.dispatchEvent(new Event('inbox-conversion-acknowledge')));
    await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-created', '1'); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1'); expect(prompts).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
  });

  test('keeps inbox cost review read-only and closes without a false discard warning', async ({ page }, testInfo) => {
    const api = await mountInboxConversionProbe(page, 'allocation', 'network', false), host = page.locator('#inbox-conversion-probe'), dialog = page.getByRole('dialog', { name: 'Erkannte Rechnungsdaten · Stahlbauteile-Nord.pdf', exact: true });
    await expect(dialog.getByRole('radio')).toHaveCount(2); for (const radio of await dialog.getByRole('radio').all()) await expect(radio).toBeDisabled(); await expect(dialog.getByRole('checkbox')).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true })).toHaveCount(0);
    await dialog.getByRole('region', { name: 'Nebenkosten verteilen', exact: true }).scrollIntoViewIfNeeded(); await testInfo.attach('inbox-conversion-readonly', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-writes', '0'); await expect(host).toHaveAttribute('data-created', '0'); expect(prompts).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch, kind] of [[1280, false, 'order'], [900, false, 'confirmation'], [390, false, 'order'], [320, false, 'confirmation'], [390, true, 'order']] as const) {
    test.describe(`order document failed import layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: 850 }, hasTouch: touch, isMobile: touch });
      test('retains the locked project and review choices through rejected closes', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = await mountOrderImportProbe(page, kind), host = page.locator('#order-import-probe');
        const dialog = page.getByRole('dialog', { name: kind === 'order' ? 'Bestellung aus Datei übernehmen' : 'Lieferanten-AB prüfen', exact: true });
        const project = dialog.getByRole('combobox', { name: 'Zuordnung der importierten Bestellung' }), confirmation = dialog.getByRole('checkbox', { name: 'Belegübernahme bestätigen' });
        await expect(confirmation).toBeVisible(); if (kind === 'order') await project.selectOption('project-nord');
        await confirmation.check(); await dialog.getByRole('button', { name: kind === 'order' ? 'Bestellung zur Freigabe übernehmen' : 'Lieferanten-AB übernehmen', exact: true }).click();
        await expect(dialog.getByRole('alert')).toContainText('nicht automatisch zwischengespeichert'); await expect(confirmation).toBeChecked(); await expect(confirmation).toBeDisabled();
        if (kind === 'order') { await expect(project).toHaveValue('project-nord'); await expect(project).toBeDisabled(); }
        await expect(dialog.getByRole('button', { name: /^(Bestellung zur Freigabe übernehmen|Lieferanten-AB übernehmen|Erneut prüfen)$/ })).toHaveCount(0);
        let prompts = 0; const rejectClose = () => page.once('dialog', async prompt => { prompts += 1; expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); });
        rejectClose(); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
        rejectClose(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click();
        rejectClose(); await page.keyboard.press('Escape'); expect(prompts).toBe(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(confirmation).toBeChecked();
        await confirmation.scrollIntoViewIfNeeded(); await testInfo.attach(`order-import-failure-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        await dialog.getByRole('alert').scrollIntoViewIfNeeded(); await testInfo.attach(`order-import-failure-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        if (kind === 'order') {
          const bounds = await project.evaluate(element => { const r = element.getBoundingClientRect(), d = element.closest('[role="dialog"]')!.getBoundingClientRect(); return { left: r.left, right: r.right, ownerLeft: d.left, ownerRight: d.right }; });
          expect(bounds.left).toBeGreaterThanOrEqual(bounds.ownerLeft - 1); expect(bounds.right).toBeLessThanOrEqual(bounds.ownerRight + 1); await expect(project).toHaveValue('project-nord');
        }
        await page.setViewportSize({ width: 320, height: 480 }); await expect(confirmation).toBeChecked(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        if (width === 320) { await dialog.getByRole('alert').scrollIntoViewIfNeeded(); await testInfo.attach('order-import-failure-320-compact', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); }
        const requests = JSON.parse((await host.getAttribute('data-requests'))!); expect(requests).toHaveLength(1);
        if (kind === 'order') expect(requests[0]).toEqual({ kind, input: { supplierId: 'supplier-nord', currency: 'EUR', expectedDate: '2026-11-15', projectId: 'project-nord', deliveryAddress: 'Baustellenweg 12, 34117 Kassel', sourceDocument: { itemId: 'order-document', expectedSha256: 'a'.repeat(64), expectedExtractionHash: 'b'.repeat(64), confirmation: 'IMPORT_PURCHASE_ORDER_DOCUMENT' }, lines: [{ inventoryItemId: 'item-nord', quantity: 10, unitPrice: 20 }] } });
        else expect(requests[0]).toEqual({ kind, id: 'order-document', input: { orderId: 'order-nord', dispatchId: 'dispatch-nord', expectedOrderVersion: 7, expectedSha256: 'a'.repeat(64), expectedExtractionHash: 'b'.repeat(64), confirmation: 'IMPORT_SUPPLIER_CONFIRMATION_DOCUMENT' } });
        expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); await expect(host).toHaveAttribute('data-refreshed', '0');
        page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
        await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1');
        expect(JSON.parse((await host.getAttribute('data-reads'))!).sort()).toEqual(kind === 'order' ? ['options', 'review'] : ['review']); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  for (const kind of ['order', 'confirmation'] as const) {
    test(`closes a confirmed ${kind} import without discard after overview failure`, async ({ page }, testInfo) => {
      const api = await mountOrderImportProbe(page, kind, 'refresh_error'), host = page.locator('#order-import-probe');
      const dialog = page.getByRole('dialog', { name: kind === 'order' ? 'Bestellung aus Datei übernehmen' : 'Lieferanten-AB prüfen', exact: true }), confirmation = dialog.getByRole('checkbox', { name: 'Belegübernahme bestätigen' });
      await expect(confirmation).toBeVisible(); if (kind === 'order') await dialog.getByRole('combobox').selectOption('project-nord'); await confirmation.check();
      await dialog.getByRole('button', { name: kind === 'order' ? 'Bestellung zur Freigabe übernehmen' : 'Lieferanten-AB übernehmen', exact: true }).click();
      await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); await expect(confirmation).toBeDisabled();
      await page.keyboard.press('Escape'); await expect(host).toHaveAttribute('data-closed', '0');
      await confirmation.scrollIntoViewIfNeeded(); await testInfo.attach(`order-import-pending-${kind}`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      await host.evaluate(element => element.dispatchEvent(new Event('order-import-acknowledge')));
      await expect(dialog.getByRole('alert')).toContainText('Übernahme gespeichert, Übersicht nicht aktualisiert');
      await expect(dialog.getByRole('status')).toContainText(kind === 'order' ? 'Bestellung zur Freigabe angelegt.' : 'Lieferantenbestätigung gespeichert.');
      await expect(confirmation).toHaveCount(0); await expect(dialog.getByText('nicht automatisch zwischengespeichert', { exact: false })).toHaveCount(0);
      await expect(dialog.getByRole('button', { name: /^(Bestellung zur Freigabe übernehmen|Lieferanten-AB übernehmen|Erneut prüfen)$/ })).toHaveCount(0);
      const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
      await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-refreshed', '1'); await expect(host).toHaveAttribute('data-writes', '1');
      expect(prompts).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
    });
  }

  test('keeps a read-only order document inspection free of import and discard actions', async ({ page }, testInfo) => {
    const api = await mountOrderImportProbe(page, 'order', 'network', false), host = page.locator('#order-import-probe'), dialog = page.getByRole('dialog', { name: 'Bestellung aus Datei übernehmen', exact: true });
    await expect(dialog.getByText('Schreibgeschützte Ansicht – keine Übernahme.', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('combobox')).toHaveCount(0); await expect(dialog.getByRole('checkbox')).toHaveCount(0); await expect(dialog.getByRole('button', { name: 'Bestellung zur Freigabe übernehmen', exact: true })).toHaveCount(0);
    await testInfo.attach('order-import-readonly', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-writes', '0'); await expect(host).toHaveAttribute('data-refreshed', '0'); expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual(['review']);
    expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
  });

  for (const [width, touch, mode] of [[1280, false, 'single'], [900, false, 'multi'], [390, false, 'multi'], [320, false, 'single'], [390, true, 'multi']] as const) {
    test.describe(`delivery receipt failed booking layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: 850 }, hasTouch: touch, isMobile: touch });
      test('retains locked receipt review and labels the booking outcome as unknown', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountDeliveryReceiptProbe(page, mode), host = page.locator('#delivery-receipt-probe');
        const dialog = page.getByRole('dialog', { name: 'Lieferschein prüfen · Lieferschein-Nord.pdf', exact: true });
        if (mode === 'multi') { const selects = dialog.getByRole('combobox'); await expect(selects).toHaveCount(2); for (let i = 0; i < 2; i += 1) await selects.nth(i).selectOption(String(i)); await dialog.getByRole('button', { name: 'Zuordnung prüfen', exact: true }).click(); }
        const confirmation = dialog.getByRole('checkbox'); await confirmation.check(); await dialog.getByRole('button', { name: mode === 'single' ? 'Wareneingang verbindlich buchen' : 'Alle Wareneingänge gemeinsam buchen', exact: true }).click();
        await expect(dialog.getByRole('alert')).toContainText('nicht automatisch zwischengespeichert'); await expect(confirmation).toBeChecked(); await expect(confirmation).toBeDisabled();
        await expect(dialog.getByText('Buchungsstand unbestätigt – Bestand aktualisieren.', { exact: true })).toBeVisible(); await expect(dialog.getByText('Restmengen stammen aus der Prüfung vor dem Buchungsversuch und zeigen keinen bestätigten aktuellen Bestand.', { exact: true })).toHaveCount(1);
        await expect(dialog.getByText(/plausibel – (noch )?nicht gebucht/)).toHaveCount(0);
        if (mode === 'multi') { for (let i = 0; i < 2; i += 1) { await expect(dialog.getByRole('combobox').nth(i)).toHaveValue(String(i)); await expect(dialog.getByRole('combobox').nth(i)).toBeDisabled(); } }
        await expect(dialog.getByRole('button', { name: /^(Wareneingang verbindlich buchen|Alle Wareneingänge gemeinsam buchen|Zuordnung prüfen|Erneut prüfen)$/ })).toHaveCount(0);
        let prompts = 0; const rejectClose = () => page.once('dialog', async prompt => { prompts += 1; expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); });
        rejectClose(); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); rejectClose(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); rejectClose(); await page.keyboard.press('Escape');
        expect(prompts).toBe(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(confirmation).toBeChecked();
        await confirmation.scrollIntoViewIfNeeded(); await testInfo.attach(`delivery-receipt-failure-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await dialog.getByRole('alert').scrollIntoViewIfNeeded();
        await testInfo.attach(`delivery-receipt-failure-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.setViewportSize({ width: 320, height: 480 }); await expect(confirmation).toBeChecked(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const table = dialog.getByRole('region', { name: 'Lieferpositionen, bei Bedarf seitlich scrollen', exact: true }); expect(await table.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true); await table.evaluate(element => { element.scrollLeft = element.scrollWidth; }); expect(await table.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
        if (width === 320) { await dialog.getByRole('alert').scrollIntoViewIfNeeded(); await testInfo.attach('delivery-receipt-failure-320-compact', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); }
        const requests = JSON.parse((await host.getAttribute('data-requests'))!); expect(requests).toHaveLength(1);
        const hashes = { expectedSha256: 'a'.repeat(64), expectedExtractionHash: 'b'.repeat(64) };
        if (mode === 'single') expect(requests[0]).toEqual({ mode, id: 'delivery-document', input: { orderId: 'order-1', expectedOrderVersion: 7, ...hashes, confirmation: 'CONFIRM_DELIVERY_NOTE_GOODS_RECEIPT' } });
        else {
          const assignments = [1, 2].map(id => ({ deliveryLineNumber: id, orderId: `order-${id}`, orderLineId: `line-${id}` }));
          expect(requests[0]).toEqual({ mode, id: 'delivery-document', input: { assignments, ...hashes, expectedOrderVersions: [{ orderId: 'order-1', version: 7 }, { orderId: 'order-2', version: 9 }], confirmation: 'CONFIRM_MULTI_ORDER_GOODS_RECEIPT' } });
          expect(JSON.parse((await host.getAttribute('data-checked-request'))!)).toEqual({ ...hashes, assignments });
        }
        expect(await dialog.innerText()).not.toContain('€'); await expect(dialog.getByRole('columnheader', { name: /preis/i })).toHaveCount(0);
        expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); await expect(host).toHaveAttribute('data-refreshed', '0');
        page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
        await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1'); expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual(mode === 'single' ? ['review'] : ['review', 'allocation']); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  for (const mode of ['single', 'multi'] as const) {
    test(`keeps confirmed ${mode} receipt success after a controlled overview failure`, async ({ page }, testInfo) => {
      const api = await mountDeliveryReceiptProbe(page, mode, 'refresh_error'), host = page.locator('#delivery-receipt-probe'), dialog = page.getByRole('dialog', { name: 'Lieferschein prüfen · Lieferschein-Nord.pdf', exact: true });
      if (mode === 'multi') { const selects = dialog.getByRole('combobox'); await expect(selects).toHaveCount(2); for (let i = 0; i < 2; i += 1) await selects.nth(i).selectOption(String(i)); await dialog.getByRole('button', { name: 'Zuordnung prüfen', exact: true }).click(); }
      const confirmation = dialog.getByRole('checkbox'); await confirmation.check(); await dialog.getByRole('button', { name: mode === 'single' ? 'Wareneingang verbindlich buchen' : 'Alle Wareneingänge gemeinsam buchen', exact: true }).click();
      await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); await expect(confirmation).toBeDisabled(); await page.keyboard.press('Escape'); await expect(host).toHaveAttribute('data-closed', '0');
      await confirmation.scrollIntoViewIfNeeded(); await testInfo.attach(`delivery-receipt-pending-${mode}`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      await host.evaluate(element => element.dispatchEvent(new Event('delivery-receipt-acknowledge')));
      await expect(dialog.getByRole('status')).toContainText(mode === 'single' ? 'Wareneingang erfolgreich gebucht.' : 'Sammel-Wareneingang erfolgreich gebucht.'); await expect(confirmation).toHaveCount(0); await expect(dialog.getByRole('alert')).toHaveCount(0);
      await expect(dialog.getByRole('button', { name: /^(Wareneingang verbindlich buchen|Alle Wareneingänge gemeinsam buchen|Zuordnung prüfen|Erneut prüfen)$/ })).toHaveCount(0);
      const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
      await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-refreshed', '1'); await expect(host).toHaveAttribute('data-writes', '1');
      expect(prompts).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
    });
  }

  test('keeps read-only receipt inspection free of booking and discard actions', async ({ page }, testInfo) => {
    const api = await mountDeliveryReceiptProbe(page, 'single', 'network', false), host = page.locator('#delivery-receipt-probe'), dialog = page.getByRole('dialog', { name: 'Lieferschein prüfen · Lieferschein-Nord.pdf', exact: true });
    await expect(dialog.getByText('Schreibgeschützte Ansicht. Es wird kein Wareneingang gebucht.', { exact: true })).toBeVisible(); await expect(dialog.getByRole('checkbox')).toHaveCount(0); await expect(dialog.getByRole('button', { name: 'Wareneingang verbindlich buchen', exact: true })).toHaveCount(0);
    await testInfo.attach('delivery-receipt-readonly', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-writes', '0'); await expect(host).toHaveAttribute('data-refreshed', '0'); expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual(['review']); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
  });

  for (const [owner, width, touch] of [
    ['delivery', 1280, false], ['delivery', 320, false], ['order', 1280, false], ['order', 320, false],
    ['inbox', 1280, false], ['inbox', 320, false], ['comparison', 1280, false], ['comparison', 320, false], ['delivery', 390, true],
  ] as const) {
    test.describe(`compact review header ${owner} ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 720 }, hasTouch: touch, isMobile: touch });
      test('keeps full accessible instructions and usable content space without changing reviewed input', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = owner === 'delivery' ? await mountDeliveryReceiptProbe(page, 'multi') : owner === 'order' ? await mountOrderImportProbe(page, 'order') : owner === 'inbox' ? await mountInboxConversionProbe(page) : await mountCompactInvoiceReviewProbe(page);
        const host = page.locator(owner === 'delivery' ? '#delivery-receipt-probe' : owner === 'order' ? '#order-import-probe' : owner === 'inbox' ? '#inbox-conversion-probe' : '#compact-invoice-review-probe');
        const title = owner === 'delivery' ? 'Lieferschein prüfen · Lieferschein-Nord.pdf' : owner === 'order' ? 'Bestellung aus Datei übernehmen' : owner === 'inbox' ? 'Erkannte Rechnungsdaten · Stahlbauteile-Nord.pdf' : 'Rechnungsabgleich · ER-NORD-123';
        const dialog = page.getByRole('dialog', { name: title, exact: true }), body = dialog.locator('[data-dialog-body]'), instructions = dialog.locator('[data-document-instructions]');
        const fullText = owner === 'delivery' ? 'Erkannte Daten mit dem tatsächlichen Warenempfang vergleichen. Erst die ausdrückliche Bestätigung bucht einen Wareneingang.' : owner === 'order' ? 'Angaben mit dem Original prüfen. Die Übernahme versendet nichts und bucht keinen Warenempfang.' : owner === 'inbox' ? 'Rechnungsdaten prüfen – keine Freigabe und keine Zahlung.' : 'Nur lesende Prüfung von Bestellung, Wareneingang und Rechnung. Keine Freigabe, Zahlung oder Änderung des gespeicherten Prüfstatus.';
        await expect(instructions).toHaveText(fullText); await expect(dialog).toHaveAccessibleDescription(fullText); await expect(dialog.getByText(fullText, { exact: true })).toHaveCount(1);
        expect(await instructions.evaluate(element => element.closest('[data-dialog-body]') !== null)).toBe(true);
        expect(await instructions.evaluate(element => getComputedStyle(element).display !== 'none' && getComputedStyle(element).visibility !== 'hidden' && !element.className.match(/truncate|line-clamp|sr-only/))).toBe(true);
        if (owner === 'delivery') { const selects = dialog.getByRole('combobox'); await expect(selects).toHaveCount(2); for (let i = 0; i < 2; i += 1) await selects.nth(i).selectOption(String(i)); await dialog.getByRole('button', { name: 'Zuordnung prüfen', exact: true }).click(); await dialog.getByRole('checkbox').check(); }
        else if (owner === 'order') { await dialog.getByRole('combobox').selectOption('project-nord'); await dialog.getByRole('checkbox').check(); }
        else if (owner === 'inbox') { await dialog.getByRole('textbox', { name: 'Nachweis für § 13b', exact: true }).fill(' Original geprüft · Werkhalle Nord '); await dialog.getByRole('checkbox').check(); }
        await body.evaluate(element => { element.scrollTop = 0; }); await testInfo.attach(`compact-review-${owner}-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); await body.evaluate(element => { element.scrollTop = 0; });
        await expect.poll(async () => body.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(100);
        const bounds = await dialog.evaluate(element => { const d = element.getBoundingClientRect(), b = element.querySelector('[data-dialog-body]')!.getBoundingClientRect(), s = element.querySelector('[data-document-summary]')!.getBoundingClientRect(), f = element.querySelector('.dialog-footer')!.getBoundingClientRect(), close = element.querySelector('[aria-label="Dialog schließen"]')!.getBoundingClientRect(); return { dialog: { left: d.left, right: d.right, top: d.top, bottom: d.bottom }, body: { top: b.top, bottom: b.bottom }, summary: { left: s.left, right: s.right, bottom: s.bottom }, footer: { top: f.top, bottom: f.bottom }, close: { left: close.left, right: close.right, top: close.top, bottom: close.bottom } }; });
        expect(bounds.summary.left).toBeGreaterThanOrEqual(bounds.dialog.left); expect(bounds.summary.right).toBeLessThanOrEqual(bounds.dialog.right); expect(bounds.summary.bottom).toBeLessThanOrEqual(bounds.body.top + 1);
        expect(bounds.body.bottom).toBeLessThanOrEqual(bounds.footer.top + 1); expect(bounds.footer.bottom).toBeLessThanOrEqual(bounds.dialog.bottom + 1);
        expect(bounds.close.left).toBeGreaterThanOrEqual(bounds.dialog.left); expect(bounds.close.right).toBeLessThanOrEqual(bounds.dialog.right); expect(bounds.close.top).toBeGreaterThanOrEqual(bounds.dialog.top); expect(bounds.close.bottom).toBeLessThanOrEqual(bounds.dialog.bottom);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await expect(instructions).toHaveText(fullText); await expect(dialog).toHaveAccessibleDescription(fullText); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible();
        if (owner !== 'comparison') { await expect(dialog.getByRole('checkbox')).toBeChecked(); if (owner === 'order') await expect(dialog.getByRole('combobox')).toHaveValue('project-nord'); if (owner === 'inbox') await expect(dialog.getByRole('textbox', { name: 'Nachweis für § 13b', exact: true })).toHaveValue(' Original geprüft · Werkhalle Nord '); if (owner === 'delivery') for (let i = 0; i < 2; i += 1) await expect(dialog.getByRole('combobox').nth(i)).toHaveValue(String(i)); }
        await testInfo.attach(`compact-review-${owner}-${width}-${touch}-dark-320`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        if (owner !== 'comparison') { let prompts = 0; const reject = () => page.once('dialog', async prompt => { prompts += 1; expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); }); reject(); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); reject(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); reject(); await page.keyboard.press('Escape'); expect(prompts).toBe(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(dialog.getByRole('checkbox')).toBeChecked(); page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); }
        else { const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await expect(dialog.getByRole('button', { name: 'Vergleich neu laden', exact: true })).toBeVisible(); expect(await dialog.getByRole('checkbox').count()).toBe(0); expect(prompts).toEqual([]); }
        await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '0');
        if (owner === 'delivery') expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual(['review', 'allocation']); else if (owner === 'order') expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual(['review', 'options']); else if (owner === 'inbox') expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual(['extraction', 'proposal']); else await expect(host).toHaveAttribute('data-reads', '1');
        expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  for (const [owner, width, touch] of [['order', 1280, false], ['order', 320, false], ['order', 390, true], ['delivery', 1280, false], ['delivery', 320, false], ['delivery', 390, true]] as const) {
    test.describe(`selection readout layout ${owner} ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('shows the full selected identity and preserves it through an unconfirmed write', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = owner === 'order' ? await mountOrderImportProbe(page, 'order', 'network', true, true) : await mountDeliveryReceiptProbe(page, 'multi', 'network', true, true);
        const host = page.locator(owner === 'order' ? '#order-import-probe' : '#delivery-receipt-probe'), dialog = page.getByRole('dialog', { name: owner === 'order' ? 'Bestellung aus Datei übernehmen' : 'Lieferschein prüfen · Lieferschein-Nord.pdf', exact: true });
        const selects = dialog.getByRole('combobox'), notes = dialog.getByRole('note'); await expect(selects).toHaveCount(owner === 'order' ? 1 : 2); await expect(notes).toHaveCount(0);
        await selects.first().selectOption(owner === 'order' ? 'project-nord' : '0');
        if (owner === 'delivery') await selects.nth(1).selectOption('1'); await expect(notes).toHaveCount(owner === 'order' ? 1 : 2);
        const token = 'Montageabschnitt-ohne-Trennzeichen-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        for (const note of await notes.all()) await expect(note).toContainText(token);
        if (owner === 'order') { await expect(notes.first()).toContainText('Baustellenweg 12'); await expect(notes.first()).toContainText('Tor 3 · Annahme Werkhalle Nord'); await expect(notes.first()).toContainText('34117 Kassel'); await expect(selects.first()).toHaveAccessibleName('Zuordnung der importierten Bestellung'); }
        else { for (const note of await notes.all()) await expect(note).toContainText('Offen laut Auswahlstand: 4,125 Stk.'); await expect(selects.first()).toHaveAccessibleName('Zuordnung Position 1 · Stahlprofil 1 · Werkhalle Nord · 1,5 Stk.'); await dialog.getByRole('button', { name: 'Zuordnung prüfen', exact: true }).click(); await expect(dialog.getByText('Position 1 → BE-NORD-1: Rest 2,625', { exact: true })).toBeVisible(); }
        for (const select of await selects.all()) { await expect(select).toHaveAccessibleDescription(new RegExp(token, 'u')); expect(await select.evaluate(element => { const id = element.getAttribute('aria-describedby'); return Boolean(id && document.getElementById(id)?.closest('[role="note"]')); })).toBe(true); }
        await dialog.getByRole('checkbox').check(); await notes.first().scrollIntoViewIfNeeded(); await testInfo.attach(`selection-readout-${owner}-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await dialog.getByRole('button', { name: owner === 'order' ? 'Bestellung zur Freigabe übernehmen' : 'Alle Wareneingänge gemeinsam buchen', exact: true }).click();
        await expect(dialog.getByRole('alert')).toContainText(owner === 'order' ? 'Übernahme nicht bestätigt' : 'Sammelbuchung nicht bestätigt'); for (const select of await selects.all()) await expect(select).toBeDisabled(); await expect(dialog.getByRole('checkbox')).toBeChecked(); await expect(dialog.getByRole('checkbox')).toBeDisabled();
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); await notes.first().scrollIntoViewIfNeeded();
        for (const note of await notes.all()) {
          await expect(note).toContainText(token);
          const bounds = await note.evaluate(element => { const r = element.getBoundingClientRect(), d = element.closest('[data-dialog-body]')!.getBoundingClientRect(); return { left: r.left, right: r.right, ownerLeft: d.left, ownerRight: d.right, fits: element.scrollWidth <= element.clientWidth + 1 }; });
          expect(bounds.left).toBeGreaterThanOrEqual(bounds.ownerLeft - 1); expect(bounds.right).toBeLessThanOrEqual(bounds.ownerRight + 1); expect(bounds.fits).toBe(true);
        }
        await testInfo.attach(`selection-readout-${owner}-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        if (owner === 'order') { await expect(selects.first()).toHaveValue('project-nord'); await expect(notes.first()).toContainText('Tor 3 · Annahme Werkhalle Nord'); } else for (let i = 0; i < 2; i += 1) await expect(selects.nth(i)).toHaveValue(String(i));
        let prompts = 0; const reject = () => page.once('dialog', async prompt => { prompts += 1; expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); });
        reject(); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); reject(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); reject(); await page.keyboard.press('Escape'); expect(prompts).toBe(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(dialog.getByRole('checkbox')).toBeChecked();
        const requests = JSON.parse((await host.getAttribute('data-requests'))!); expect(requests).toHaveLength(1); const hashes = { expectedSha256: 'a'.repeat(64), expectedExtractionHash: 'b'.repeat(64) };
        if (owner === 'order') expect(requests[0]).toEqual({ kind: 'order', input: { supplierId: 'supplier-nord', currency: 'EUR', expectedDate: '2026-11-15', projectId: 'project-nord', deliveryAddress: 'Baustellenweg 12\nTor 3 · Annahme Werkhalle Nord\n34117 Kassel', sourceDocument: { itemId: 'order-document', ...hashes, confirmation: 'IMPORT_PURCHASE_ORDER_DOCUMENT' }, lines: [{ inventoryItemId: 'item-nord', quantity: 10, unitPrice: 20 }] } });
        else { expect(requests[0]).toEqual({ mode: 'multi', id: 'delivery-document', input: { assignments: [1, 2].map(id => ({ deliveryLineNumber: id, orderId: `order-${id}`, orderLineId: `line-${id}` })), ...hashes, expectedOrderVersions: [{ orderId: 'order-1', version: 7 }, { orderId: 'order-2', version: 9 }], confirmation: 'CONFIRM_MULTI_ORDER_GOODS_RECEIPT' } }); expect(await dialog.innerText()).not.toContain('€'); }
        await expect(host).toHaveAttribute('data-refreshed', '0'); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
        page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1');
        expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual(owner === 'order' ? ['review', 'options'] : ['review', 'allocation']); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  for (const owner of ['order', 'delivery'] as const) {
    test(`keeps full ${owner} selection readouts during a pending write and clears them after success`, async ({ page }, testInfo) => {
      const api = owner === 'order' ? await mountOrderImportProbe(page, 'order', 'refresh_error', true, true) : await mountDeliveryReceiptProbe(page, 'multi', 'refresh_error', true, true);
      const host = page.locator(owner === 'order' ? '#order-import-probe' : '#delivery-receipt-probe'), dialog = page.getByRole('dialog', { name: owner === 'order' ? 'Bestellung aus Datei übernehmen' : 'Lieferschein prüfen · Lieferschein-Nord.pdf', exact: true }), selects = dialog.getByRole('combobox');
      await selects.first().selectOption(owner === 'order' ? 'project-nord' : '0'); if (owner === 'delivery') { await selects.nth(1).selectOption('1'); await dialog.getByRole('button', { name: 'Zuordnung prüfen', exact: true }).click(); }
      await dialog.getByRole('checkbox').check(); await dialog.getByRole('button', { name: owner === 'order' ? 'Bestellung zur Freigabe übernehmen' : 'Alle Wareneingänge gemeinsam buchen', exact: true }).click(); await expect(host).toHaveAttribute('data-writes', '1');
      await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); for (const select of await selects.all()) await expect(select).toBeDisabled();
      await expect(dialog.getByRole('note').first()).toContainText('Montageabschnitt-ohne-Trennzeichen-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ'); await dialog.getByRole('note').first().scrollIntoViewIfNeeded(); await testInfo.attach(`selection-readout-pending-${owner}`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      await page.keyboard.press('Escape'); await expect(host).toHaveAttribute('data-closed', '0'); await host.evaluate((element, event) => element.dispatchEvent(new Event(event)), owner === 'order' ? 'order-import-acknowledge' : 'delivery-receipt-acknowledge');
      await expect(dialog.getByRole('status')).toContainText(owner === 'order' ? 'Bestellung zur Freigabe angelegt.' : 'Sammel-Wareneingang erfolgreich gebucht.'); await expect(dialog.getByRole('note')).toHaveCount(0); await expect(host).toHaveAttribute('data-refreshed', '1');
      const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1'); expect(prompts).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
    });
  }

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`manual receipt entry layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps receipt actions fixed and retains multiline input after an unconfirmed write', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountManualReceiptProbe(page), host = page.locator('#manual-receipt-probe'), dialog = page.getByRole('dialog', { name: 'Wareneingang zu BE-MANUELL-123', exact: true });
        const body = dialog.locator('[data-dialog-body]'), submit = dialog.getByRole('button', { name: 'Wareneingang verbindlich buchen', exact: true }), adopt = dialog.getByRole('button', { name: 'Alle offenen Mengen übernehmen', exact: true }), quantities = dialog.getByRole('textbox', { name: /^Liefermenge /u }), note = dialog.getByRole('textbox', { name: 'Notiz zur Lieferung', exact: true });
        await expect(quantities).toHaveCount(6); await expect(quantities.first()).toHaveValue(''); await submit.click(); await expect(dialog.getByRole('alert')).toContainText('mindestens eine'); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0');
        await adopt.click(); await expect(quantities.first()).toHaveValue('6'); for (let i = 1; i < 6; i += 1) await expect(quantities.nth(i)).toHaveValue('5'); await expect(host).toHaveAttribute('data-writes', '0');
        await quantities.first().fill('2,125'); for (let i = 1; i < 6; i += 1) await quantities.nth(i).fill(''); await dialog.getByRole('textbox', { name: 'Lieferanten-Lieferscheinnummer', exact: true }).fill(' LS-25 ');
        await dialog.getByLabel('Eingangsdatum', { exact: true }).fill('2026-10-25'); await note.fill('Tor 3 geprüft'); await note.press('End'); await note.press('Enter'); await note.pressSequentially('Rest folgt'); await expect(note).toHaveValue('Tor 3 geprüft\nRest folgt'); await expect(host).toHaveAttribute('data-writes', '0');
        expect(await submit.evaluate(element => Boolean((element as HTMLButtonElement).form && !element.closest('[data-dialog-body]') && !(element as HTMLButtonElement).form!.contains(element)))).toBe(true);
        await body.evaluate(element => { element.scrollTop = 0; }); const before = await submit.boundingBox(); await body.evaluate(element => { element.scrollTop = element.scrollHeight; }); const after = await submit.boundingBox(); expect(Math.abs(before!.y - after!.y)).toBeLessThanOrEqual(1); await expect(submit).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible();
        await note.scrollIntoViewIfNeeded(); await testInfo.attach(`manual-receipt-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await submit.click();
        await expect(dialog.getByRole('alert')).toContainText('Buchung nicht bestätigt'); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(submit).toBeDisabled(); await expect(quantities.first()).toBeDisabled(); await expect(note).toBeDisabled();
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 });
        await expect(quantities.first()).toHaveValue('2,125'); await expect(note).toHaveValue('Tor 3 geprüft\nRest folgt'); await expect.poll(async () => body.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(100);
        const bounds = await adopt.evaluate(element => { const r = element.getBoundingClientRect(), b = element.closest('[data-dialog-body]')!.getBoundingClientRect(); return { left: r.left, right: r.right, ownerLeft: b.left, ownerRight: b.right, wraps: getComputedStyle(element).whiteSpace === 'normal' }; }); expect(bounds.left).toBeGreaterThanOrEqual(bounds.ownerLeft - 1); expect(bounds.right).toBeLessThanOrEqual(bounds.ownerRight + 1); expect(bounds.wraps).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await dialog.getByRole('alert').scrollIntoViewIfNeeded(); await testInfo.attach(`manual-receipt-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        let prompts = 0; const reject = () => page.once('dialog', async prompt => { prompts += 1; expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); }); reject(); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); reject(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); reject(); await page.keyboard.press('Escape'); expect(prompts).toBe(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(note).toHaveValue('Tor 3 geprüft\nRest folgt');
        expect(JSON.parse((await host.getAttribute('data-requests'))!)).toEqual([{ expectedVersion: 7, receiptDate: '2026-10-25', supplierDeliveryNoteNumber: 'LS-25', notes: 'Tor 3 geprüft\nRest folgt', lines: [{ purchaseOrderLineId: 'manual-line-1', quantity: 2.125 }] }]); expect(await dialog.innerText()).not.toContain('€'); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
        page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1'); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('submits manual receipt by keyboard with a locked pending state and acknowledged success', async ({ page }, testInfo) => {
    const api = await mountManualReceiptProbe(page, 'success'), host = page.locator('#manual-receipt-probe'), dialog = page.getByRole('dialog', { name: 'Wareneingang zu BE-MANUELL-123', exact: true }), quantities = dialog.getByRole('textbox', { name: /^Liefermenge /u });
    await quantities.first().fill('1,125'); await dialog.getByLabel('Eingangsdatum', { exact: true }).fill('2026-10-25'); const reference = dialog.getByRole('textbox', { name: 'Lieferanten-Lieferscheinnummer', exact: true }); await reference.fill('LS-ENTER'); await reference.press('Enter');
    await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); await expect(quantities.first()).toBeDisabled(); await page.keyboard.press('Escape'); await expect(host).toHaveAttribute('data-closed', '0');
    await testInfo.attach('manual-receipt-pending', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await host.evaluate(element => element.dispatchEvent(new Event('manual-receipt-acknowledge')));
    await expect(dialog.getByRole('status')).toContainText('Wareneingang gespeichert.'); await expect(dialog.getByRole('alert')).toHaveCount(0); await expect(dialog.getByRole('button', { name: 'Wareneingang verbindlich buchen', exact: true })).toBeDisabled(); await expect(quantities.first()).toHaveValue('1,125');
    await dialog.getByRole('status').scrollIntoViewIfNeeded(); await testInfo.attach('manual-receipt-success', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
  });

  test('focuses manual receipt date validation before allowing the unchanged receipt request', async ({ page }, testInfo) => {
    const api = await mountManualReceiptProbe(page), host = page.locator('#manual-receipt-probe'), dialog = page.getByRole('dialog', { name: 'Wareneingang zu BE-MANUELL-123', exact: true });
    await dialog.getByRole('textbox', { name: /^Liefermenge /u }).first().fill('1'); await dialog.getByLabel('Eingangsdatum', { exact: true }).fill(''); await dialog.getByRole('button', { name: 'Wareneingang verbindlich buchen', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('gültiges Eingangsdatum'); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0'); await testInfo.attach('manual-receipt-date-error', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.getByLabel('Eingangsdatum', { exact: true }).fill('2026-10-25'); await dialog.getByRole('button', { name: 'Wareneingang verbindlich buchen', exact: true }).click(); await expect(dialog.getByRole('alert')).toContainText('Buchung nicht bestätigt'); await expect(host).toHaveAttribute('data-writes', '1'); expect(api.unexpected).toEqual([]);
  });

  test('keeps a manual receipt with no open lines unbookable and cleanly closable', async ({ page }, testInfo) => {
    const api = await mountManualReceiptProbe(page, 'network', true), host = page.locator('#manual-receipt-probe'), dialog = page.getByRole('dialog', { name: 'Wareneingang zu BE-MANUELL-123', exact: true });
    await expect(dialog.getByRole('textbox', { name: /^Liefermenge /u })).toHaveCount(0); await expect(dialog.getByRole('button', { name: 'Alle offenen Mengen übernehmen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Wareneingang verbindlich buchen', exact: true })).toBeDisabled();
    await testInfo.attach('manual-receipt-empty', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-writes', '0'); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`supplier invoice entry layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps original selection separate from extraction and protects reviewed inputs', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountSupplierInvoiceEntryProbe(page), host = page.locator('#supplier-invoice-entry-probe'), dialog = page.getByRole('dialog', { name: 'Lieferantenrechnung zu BE-ER-123', exact: true });
        const original = dialog.getByLabel('Rechnungsdatei zum Auslesen', { exact: true }), number = dialog.getByRole('textbox', { name: 'Lieferanten-Rechnungsnummer', exact: true }), quantities = dialog.getByRole('textbox', { name: /^Rechnungsmenge /u }), prices = dialog.getByRole('textbox', { name: /^Nettopreis /u }), scan = dialog.getByRole('button', { name: 'Rechnung lokal auslesen', exact: true }), submit = dialog.getByRole('button', { name: 'Rechnung mit Original zur Prüfung erfassen', exact: true }), body = dialog.locator('[data-dialog-body]');
        await expect(scan).toBeDisabled(); await original.setInputFiles({ name: 'erstes-original.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 FIRST-SYNTHETIC-ORIGINAL') }); await expect(host).toHaveAttribute('data-scans', '0');
        await number.fill(' RE-MANUELL '); await dialog.getByLabel('Rechnungsdatum', { exact: true }).fill('2026-10-25'); await dialog.getByLabel('Fällig am', { exact: true }).fill('2026-11-08'); await quantities.first().fill('2,125'); await prices.first().fill('6,1234');
        let replacements = 0; page.once('dialog', async prompt => { replacements += 1; expect(prompt.message()).toContain('vorhandene Rechnungsangaben ersetzen'); await prompt.dismiss(); }); await scan.click();
        expect(replacements).toBe(1); await expect(host).toHaveAttribute('data-scans', '0'); await expect(number).toHaveValue(' RE-MANUELL '); await expect(quantities.first()).toHaveValue('2,125');
        page.once('dialog', async prompt => { replacements += 1; expect(prompt.message()).toContain('vorhandene Rechnungsangaben ersetzen'); await prompt.accept(); }); await scan.click();
        await expect(dialog.getByRole('status')).toContainText('Dokumentauswertung abgeschlossen'); await expect(number).toHaveValue('RE-AUSGELESEN'); await expect(quantities.first()).toHaveValue('1.25'); await expect(host).toHaveAttribute('data-scans', '1'); await expect(host).toHaveAttribute('data-writes', '0'); expect(replacements).toBe(2);
        await number.fill(' RE-MANUELL '); await quantities.first().fill('2,125'); await quantities.nth(1).fill(''); await prices.first().fill('6,1234');
        const fileName = 'Originalrechnung-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ-ueberarbeitet.pdf', contents = '%PDF-1.7 SECOND-SYNTHETIC-ORIGINAL';
        await original.setInputFiles({ name: fileName, mimeType: 'application/pdf', buffer: Buffer.from(contents) }); await expect(host).toHaveAttribute('data-scans', '1'); await expect(number).toHaveValue(' RE-MANUELL '); await expect(dialog.getByText(/Dokumentauswertung abgeschlossen/)).toHaveCount(0);
        const selected = dialog.getByRole('note', { name: 'Gewählter Originalbeleg', exact: true }); await expect(selected).toHaveText(fileName); await selected.scrollIntoViewIfNeeded();
        expect(await submit.evaluate(element => Boolean((element as HTMLButtonElement).form && !element.closest('[data-dialog-body]') && !(element as HTMLButtonElement).form!.contains(element)))).toBe(true);
        await testInfo.attach(`supplier-entry-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await submit.click();
        await expect(dialog.getByRole('alert')).toContainText('Erfassung nicht bestätigt'); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(number).toBeDisabled(); await expect(scan).toBeDisabled(); await expect(submit).toBeDisabled();
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); await expect.poll(async () => body.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(100);
        await expect(number).toHaveValue(' RE-MANUELL '); await expect(quantities.first()).toHaveValue('2,125'); await expect(prices.first()).toHaveValue('6,1234'); await expect(selected).toHaveText(fileName);
        const bounds = await selected.evaluate(element => { const r = element.getBoundingClientRect(), b = element.closest('[data-dialog-body]')!.getBoundingClientRect(); return { left: r.left, right: r.right, ownerLeft: b.left, ownerRight: b.right, fits: element.scrollWidth <= element.clientWidth + 1 }; });
        expect(bounds.left).toBeGreaterThanOrEqual(bounds.ownerLeft - 1); expect(bounds.right).toBeLessThanOrEqual(bounds.ownerRight + 1); expect(bounds.fits).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await dialog.getByRole('alert').scrollIntoViewIfNeeded(); await testInfo.attach(`supplier-entry-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        let prompts = 0; const reject = () => page.once('dialog', async prompt => { prompts += 1; expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.dismiss(); }); reject(); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); reject(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); reject(); await page.keyboard.press('Escape'); expect(prompts).toBe(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(selected).toHaveText(fileName);
        const requests = JSON.parse((await host.getAttribute('data-requests'))!); expect(requests).toEqual([{ input: { purchaseOrderId: 'supplier-order', expectedOrderVersion: 7, invoiceNumber: 'RE-MANUELL', invoiceDate: '2026-10-25', dueDate: '2026-11-08', currency: 'EUR', lines: [{ purchaseOrderLineId: 'invoice-line-1', quantity: 2.125, unitPrice: 6.1234 }] }, original: { name: fileName, type: 'application/pdf', size: Buffer.byteLength(contents), contents } }]);
        expect(JSON.parse((await host.getAttribute('data-scan-files'))!)).toEqual(['erstes-original.pdf']); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
        page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1'); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('locks supplier invoice inputs and closure during an explicit pending extraction', async ({ page }, testInfo) => {
    const api = await mountSupplierInvoiceEntryProbe(page, 'pending'), host = page.locator('#supplier-invoice-entry-probe'), dialog = page.getByRole('dialog', { name: 'Lieferantenrechnung zu BE-ER-123', exact: true }), original = dialog.getByLabel('Rechnungsdatei zum Auslesen', { exact: true });
    await original.setInputFiles({ name: 'scan-original.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-SYNTHETIC-SCAN') }); await expect(host).toHaveAttribute('data-scans', '0'); await dialog.getByRole('button', { name: 'Rechnung lokal auslesen', exact: true }).click(); await expect(host).toHaveAttribute('data-scans', '1');
    await expect(dialog.getByRole('status')).toContainText('Rechnung wird lokal gelesen'); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); await expect(original).toBeDisabled(); await page.keyboard.press('Escape'); await expect(host).toHaveAttribute('data-closed', '0');
    await testInfo.attach('supplier-entry-scanning', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await host.evaluate(element => element.dispatchEvent(new Event('supplier-entry-scan-acknowledge')));
    await expect(dialog.getByRole('status')).toContainText('Dokumentauswertung abgeschlossen'); await expect(dialog.getByRole('textbox', { name: 'Lieferanten-Rechnungsnummer', exact: true })).toHaveValue('RE-AUSGELESEN'); await expect(host).toHaveAttribute('data-writes', '0');
    page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); expect(api.unexpected).toEqual([]);
  });

  test('keeps manual supplier invoice creation keyboard-accessible and locks acknowledged repeats', async ({ page }, testInfo) => {
    const api = await mountSupplierInvoiceEntryProbe(page, 'success', 'success'), host = page.locator('#supplier-invoice-entry-probe'), dialog = page.getByRole('dialog', { name: 'Lieferantenrechnung zu BE-ER-123', exact: true });
    await dialog.getByLabel('Rechnungsdatei zum Auslesen', { exact: true }).setInputFiles({ name: 'manual-original.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-SYNTHETIC-MANUAL') });
    const number = dialog.getByRole('textbox', { name: 'Lieferanten-Rechnungsnummer', exact: true }); await number.fill('RE-MANUELL'); await dialog.getByLabel('Rechnungsdatum', { exact: true }).fill('2026-10-25'); await dialog.getByLabel('Fällig am', { exact: true }).fill('2026-11-08'); await dialog.getByRole('textbox', { name: /^Rechnungsmenge /u }).first().fill('1,125'); await number.press('Enter');
    await expect(host).toHaveAttribute('data-writes', '1'); await expect(host).toHaveAttribute('data-scans', '0'); await expect(number).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); await page.keyboard.press('Escape'); await expect(host).toHaveAttribute('data-closed', '0');
    await testInfo.attach('supplier-entry-saving', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await host.evaluate(element => element.dispatchEvent(new Event('supplier-entry-save-acknowledge'))); await expect(dialog.getByRole('status')).toContainText('Lieferantenrechnung zur Prüfung erfasst.'); await expect(dialog.getByRole('button', { name: 'Rechnung mit Original zur Prüfung erfassen', exact: true })).toBeDisabled();
    await dialog.getByRole('status').scrollIntoViewIfNeeded(); await testInfo.attach('supplier-entry-success', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '1'); expect(prompts).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(api.unexpected).toEqual([]);
  });

  test('retains the original and manual values after explicit extraction fails', async ({ page }, testInfo) => {
    const api = await mountSupplierInvoiceEntryProbe(page, 'error'), host = page.locator('#supplier-invoice-entry-probe'), dialog = page.getByRole('dialog', { name: 'Lieferantenrechnung zu BE-ER-123', exact: true }), number = dialog.getByRole('textbox', { name: 'Lieferanten-Rechnungsnummer', exact: true });
    await dialog.getByLabel('Rechnungsdatei zum Auslesen', { exact: true }).setInputFiles({ name: 'failed-read-original.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-SYNTHETIC-FAILED-READ') }); await number.fill(' RE-BEHALTEN ');
    page.once('dialog', async prompt => { expect(prompt.message()).toContain('vorhandene Rechnungsangaben ersetzen'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Rechnung lokal auslesen', exact: true }).click(); await expect(dialog.getByRole('alert')).toContainText('Auslesen nicht möglich'); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(number).toBeEnabled(); await expect(number).toHaveValue(' RE-BEHALTEN '); await expect(dialog.getByRole('note', { name: 'Gewählter Originalbeleg', exact: true })).toHaveText('failed-read-original.pdf'); await expect(host).toHaveAttribute('data-writes', '0');
    await testInfo.attach('supplier-entry-read-error', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); page.once('dialog', async prompt => { expect(prompt.message()).toContain('ungespeicherte Eingaben'); await prompt.accept(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-scans', '1'); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`invoice history layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps history actions fixed and retained events readable through a failed next page', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = await mountInvoiceHistoryProbe(page), host = page.locator('#invoice-history-probe'), dialog = page.getByRole('dialog', { name: 'Rechnungshistorie · RE-HISTORIE-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true });
        const list = dialog.getByRole('list', { name: 'Dokumentierter Rechnungsverlauf', exact: true }), older = dialog.getByRole('button', { name: 'Ältere Einträge laden', exact: true }), body = dialog.locator('[data-dialog-body]');
        await expect(list.getByRole('listitem')).toHaveCount(8); await expect(list).toHaveAttribute('aria-busy', 'false');
        expect(await older.evaluate(element => !element.closest('[data-dialog-body]') && Boolean(element.closest('.dialog-footer')))).toBe(true);
        await expect(dialog).toHaveAccessibleDescription('Neueste Ereignisse zuerst. Die Ansicht ist nur lesend und zeigt ausschließlich freigegebene Auditfelder.');
        const before = await older.boundingBox(); await list.getByRole('listitem').last().scrollIntoViewIfNeeded(); const after = await older.boundingBox(); expect(Math.abs(before!.y - after!.y)).toBeLessThanOrEqual(1);
        await testInfo.attach(`invoice-history-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await older.click(); await expect(older).toBeDisabled(); await expect(list).toHaveAttribute('aria-busy', 'true'); await expect(list.getByRole('listitem')).toHaveCount(8);
        // Loading starts before the dynamic API import resolves; wait for the exact read before releasing its controlled response.
        await expect.poll(async () => JSON.parse((await host.getAttribute('data-reads'))!)).toEqual([{ invoiceId: 'history-1', cursor: null }, { invoiceId: 'history-1', cursor: 'older-cursor' }]);
        await host.evaluate(element => element.dispatchEvent(new Event('invoice-history-acknowledge'))); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(list.getByRole('listitem')).toHaveCount(8);
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 });
        await expect.poll(async () => body.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(100);
        expect(await list.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
        const reason = list.getByRole('listitem').first().getByText(/^Begründung: /u); expect(await reason.evaluate(element => getComputedStyle(element).whiteSpace)).toBe('pre-wrap');
        await expect(reason).toContainText('Prüfung aktuell-1\nLiefermenge und Originalrechnung gemeinsam prüfen.\nReferenz-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', { useInnerText: true });
        await expect(list.getByRole('listitem').first()).toContainText('Originalrechnung-aktuell-1-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ.pdf');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await dialog.getByRole('alert').scrollIntoViewIfNeeded(); await testInfo.attach(`invoice-history-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        const retry = dialog.getByRole('button', { name: 'Historie erneut laden', exact: true }); await retry.focus(); await page.keyboard.press('Enter'); await expect(list.getByRole('listitem')).toHaveCount(9);
        await expect(list.getByRole('listitem').filter({ hasText: 'Prüfung aktuell-1\n' })).toHaveCount(1); await expect(dialog.getByRole('alert')).toHaveCount(0); await expect(dialog.getByRole('button', { name: 'Ältere Einträge laden', exact: true })).toHaveCount(0);
        expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual([{ invoiceId: 'history-1', cursor: null }, { invoiceId: 'history-1', cursor: 'older-cursor' }, { invoiceId: 'history-1', cursor: 'older-cursor' }]);
        const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1');
        expect(prompts).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('closes a pending invoice history read without a discard warning and ignores its late response', async ({ page }, testInfo) => {
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountInvoiceHistoryProbe(page, 'pending'), host = page.locator('#invoice-history-probe'), dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('status')).toContainText('Rechnungshistorie wird geladen'); await expect.poll(async () => JSON.parse((await host.getAttribute('data-reads'))!).length).toBe(1);
    await testInfo.attach('invoice-history-pending', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await page.keyboard.press('Escape'); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1');
    await host.evaluate(element => element.dispatchEvent(new Event('invoice-history-acknowledge'))); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.getByRole('dialog')).toHaveCount(0); expect(prompts).toEqual([]); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  test('distinguishes an invoice history load failure from an empty documented history', async ({ page }, testInfo) => {
    const api = await mountInvoiceHistoryProbe(page, 'initial-error'), host = page.locator('#invoice-history-probe'), dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByText(/Keine Einzelereignisse/)).toHaveCount(0);
    await testInfo.attach('invoice-history-initial-error', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.getByRole('button', { name: 'Historie erneut laden', exact: true }).click(); await expect(dialog.getByText(/Keine Einzelereignisse/)).toBeVisible(); await expect(dialog.getByRole('alert')).toHaveCount(0);
    await testInfo.attach('invoice-history-empty', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual([{ invoiceId: 'history-1', cursor: null }, { invoiceId: 'history-1', cursor: null }]);
    await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); expect(api.unexpected).toEqual([]);
  });

  test('keeps the new invoice history visible when an older invoice responds late', async ({ page }, testInfo) => {
    const api = await mountInvoiceHistoryProbe(page, 'switch'), host = page.locator('#invoice-history-probe');
    await expect.poll(async () => JSON.parse((await host.getAttribute('data-reads'))!).length).toBe(1); await host.evaluate(element => element.dispatchEvent(new Event('invoice-history-switch')));
    const dialog = page.getByRole('dialog', { name: 'Rechnungshistorie · RE-ZWEITE-456', exact: true }); await expect(dialog.getByText(/^Begründung: /u)).toContainText('Prüfung zweite-rechnung');
    await host.evaluate(element => element.dispatchEvent(new Event('invoice-history-acknowledge'))); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(dialog.getByText(/Prüfung verspaetet/)).toHaveCount(0); await expect(dialog.getByRole('listitem')).toHaveCount(1);
    await testInfo.attach('invoice-history-switch', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual([{ invoiceId: 'history-1', cursor: null }, { invoiceId: 'history-2', cursor: null }]);
    await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`order history layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps history actions fixed and retained events readable through a failed next page', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = await mountOrderHistoryProbe(page), host = page.locator('#order-history-probe'), dialog = page.getByRole('dialog', { name: 'Bestellhistorie · BE-HISTORIE-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true });
        const list = dialog.getByRole('list', { name: 'Dokumentierter Bestellverlauf', exact: true }), older = dialog.getByRole('button', { name: 'Ältere Einträge laden', exact: true }), body = dialog.locator('[data-dialog-body]');
        await expect(list.locator(':scope > li')).toHaveCount(8); await expect(list).toHaveAttribute('aria-busy', 'false');
        expect(await older.evaluate(element => !element.closest('[data-dialog-body]') && Boolean(element.closest('.dialog-footer')))).toBe(true);
        await expect(dialog).toHaveAccessibleDescription('Neueste Ereignisse zuerst. Die Ansicht ist nur lesend und zeigt ausschließlich freigegebene Auditfelder.');
        const before = await older.boundingBox(); await list.locator(':scope > li').last().scrollIntoViewIfNeeded(); const after = await older.boundingBox(); expect(Math.abs(before!.y - after!.y)).toBeLessThanOrEqual(1);
        await testInfo.attach(`order-history-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await older.click(); await expect(older).toBeDisabled(); await expect(list).toHaveAttribute('aria-busy', 'true'); await expect(list.locator(':scope > li')).toHaveCount(8);
        // Loading starts before the dynamic API import resolves; wait for the exact read before releasing its controlled response.
        await expect.poll(async () => JSON.parse((await host.getAttribute('data-reads'))!)).toEqual([{ orderId: 'order-history-1', cursor: null }, { orderId: 'order-history-1', cursor: 'older-cursor' }]);
        await host.evaluate(element => element.dispatchEvent(new Event('order-history-acknowledge'))); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(list.locator(':scope > li')).toHaveCount(8);
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 });
        await expect.poll(async () => body.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(100);
        expect(await list.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
        const reason = list.locator(':scope > li').first().getByText(/^Begründung: /u); expect(await reason.evaluate(element => getComputedStyle(element).whiteSpace)).toBe('pre-wrap');
        await expect(reason).toContainText('Prüfung aktuell-1\nLiefertermin und Lieferantenbestätigung gemeinsam prüfen.\nReferenz-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', { useInnerText: true });
        const first = list.locator(':scope > li').first();
        await expect(first).toContainText('Versand: Revision 7 · E-Mail · orders-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@example.test');
        await expect(first).toContainText('Bestätigung AB-aktuell-1-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ: Abweichung · ältere Bestellrevision');
        await expect(first).toContainText('Liefertermin: 2026-11-01 → 2026-11-08'); await expect(first).toContainText('Bestellwert netto: 100.01 → 125.05');
        await expect(first).toContainText('Träger-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ: Menge 2 → 2.5, Preis 50.1234 → 50.1234');
        const deliveryError = first.getByText(/^Fehler: /u); expect(await deliveryError.evaluate(element => getComputedStyle(element).whiteSpace)).toBe('pre-wrap');
        await expect(deliveryError).toContainText('Erster Versandfehler\nZweiter Versandfehler-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', { useInnerText: true });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await dialog.getByRole('alert').scrollIntoViewIfNeeded(); await testInfo.attach(`order-history-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        const retry = dialog.getByRole('button', { name: 'Historie erneut laden', exact: true }); await retry.focus(); await page.keyboard.press('Enter'); await expect(list.locator(':scope > li')).toHaveCount(9);
        await expect(list.locator(':scope > li').filter({ hasText: 'Prüfung aktuell-1\n' })).toHaveCount(1); await expect(dialog.getByRole('alert')).toHaveCount(0); await expect(dialog.getByRole('button', { name: 'Ältere Einträge laden', exact: true })).toHaveCount(0);
        expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual([{ orderId: 'order-history-1', cursor: null }, { orderId: 'order-history-1', cursor: 'older-cursor' }, { orderId: 'order-history-1', cursor: 'older-cursor' }]);
        const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1');
        expect(prompts).toEqual([]); expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('closes a pending order history read without a discard warning and ignores its late response', async ({ page }, testInfo) => {
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountOrderHistoryProbe(page, 'pending'), host = page.locator('#order-history-probe'), dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('status')).toContainText('Bestellhistorie wird geladen'); await expect.poll(async () => JSON.parse((await host.getAttribute('data-reads'))!).length).toBe(1);
    await testInfo.attach('order-history-pending', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await page.keyboard.press('Escape'); await expect(dialog).not.toBeVisible(); await expect(host).toHaveAttribute('data-closed', '1');
    await host.evaluate(element => element.dispatchEvent(new Event('order-history-acknowledge'))); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.getByRole('dialog')).toHaveCount(0); expect(prompts).toEqual([]); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  test('distinguishes an order history load failure from an empty documented history', async ({ page }, testInfo) => {
    const api = await mountOrderHistoryProbe(page, 'initial-error'), host = page.locator('#order-history-probe'), dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByText(/Keine Einzelereignisse/)).toHaveCount(0);
    await testInfo.attach('order-history-initial-error', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.getByRole('button', { name: 'Historie erneut laden', exact: true }).click(); await expect(dialog.getByText(/Keine Einzelereignisse/)).toBeVisible(); await expect(dialog.getByRole('alert')).toHaveCount(0);
    await testInfo.attach('order-history-empty', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual([{ orderId: 'order-history-1', cursor: null }, { orderId: 'order-history-1', cursor: null }]);
    await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); expect(api.unexpected).toEqual([]);
  });

  test('keeps the new order history visible when an older order responds late', async ({ page }, testInfo) => {
    const api = await mountOrderHistoryProbe(page, 'switch'), host = page.locator('#order-history-probe');
    await expect.poll(async () => JSON.parse((await host.getAttribute('data-reads'))!).length).toBe(1); await host.evaluate(element => element.dispatchEvent(new Event('order-history-switch')));
    const dialog = page.getByRole('dialog', { name: 'Bestellhistorie · BE-ZWEITE-456', exact: true }); await expect(dialog.getByText(/^Begründung: /u)).toContainText('Prüfung zweite-bestellung');
    await host.evaluate(element => element.dispatchEvent(new Event('order-history-acknowledge'))); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(dialog.getByText(/Prüfung verspaetet/)).toHaveCount(0); await expect(dialog.getByRole('list', { name: 'Dokumentierter Bestellverlauf', exact: true }).locator(':scope > li')).toHaveCount(1);
    await testInfo.attach('order-history-switch', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    expect(JSON.parse((await host.getAttribute('data-reads'))!)).toEqual([{ orderId: 'order-history-1', cursor: null }, { orderId: 'order-history-2', cursor: null }]);
    await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`central procurement readout layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps currencies and saved statuses readable without exposing read-only writes', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountProcurementReadoutProbe(page), host = page.locator('#procurement-readout-probe');
        const volume = page.getByRole('region', { name: 'Offenes Bestellvolumen', exact: true }), card = page.getByRole('article', { name: 'Eingangsrechnung RE-USD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true });
        await expect(volume).toContainText('Mehrere Währungen'); await expect(card).toContainText('100,01 USD'); await expect(card).toContainText('In Prüfung'); await expect(card).toContainText('Gespeicherter Abgleich: Passend'); await expect(card).not.toContainText('PENDING_REVIEW');
        await expect(page.getByRole('article', { name: 'Bestellung BE-EUR-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true })).toContainText('100,01 EUR'); await expect(page.getByRole('article', { name: 'Bestellung BE-USD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true })).toContainText('200,25 USD');
        await expect(page.getByRole('article', { name: 'Eingangsrechnung RE-NULL-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true })).toContainText('0,00 EUR'); await expect(page.getByRole('article', { name: 'Eingangsrechnung RE-GUT-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true })).toContainText('-25,50 CHF');
        await card.scrollIntoViewIfNeeded(); await testInfo.attach(`procurement-readout-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 });
        const bounds = await card.evaluate(element => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, fits: element.scrollWidth <= element.clientWidth + 1 }; }); expect(bounds.left).toBeGreaterThanOrEqual(0); expect(bounds.right).toBeLessThanOrEqual(321); expect(bounds.fits).toBe(true);
        const pageFit = await page.evaluate(() => ({ fits: document.documentElement.scrollWidth <= innerWidth + 1, overflowing: [...document.querySelectorAll('#procurement-readout-probe *')].map(element => ({ element, rect: element.getBoundingClientRect() })).filter(value => value.rect.right > innerWidth + 1 && value.rect.width > innerWidth).slice(0, 10).map(value => ({ tag: value.element.tagName, classes: value.element.className, width: value.rect.width, text: value.element.textContent?.slice(0, 90) })) }));
        expect(pageFit.fits, JSON.stringify(pageFit.overflowing)).toBe(true); await expect(card).toContainText('Originalrechnung-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ.pdf');
        await card.scrollIntoViewIfNeeded(); await testInfo.attach(`procurement-readout-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await expect(page.getByRole('button', { name: 'Rechnung freigeben', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Als bezahlt markieren', exact: true })).toHaveCount(0);
        await card.getByRole('button', { name: 'Abgleich ansehen', exact: true }).click(); const dialog = page.getByRole('dialog', { name: 'Rechnungsabgleich · RE-USD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true });
        await expect(dialog).toContainText('Gespeicherter Prüfstatus: Passend'); await expect(dialog).toContainText('Aktueller Vergleich: Gesperrt'); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).not.toBeVisible(); await expect(card).toContainText('Gespeicherter Abgleich: Passend'); await expect(host).toHaveAttribute('data-changes', '0');
        expect(JSON.parse((await host.getAttribute('data-reads'))!).filter((value: string) => value.startsWith('review:'))).toEqual(['review:USD']); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('refreshes central procurement display across single mixed missing and empty currency snapshots', async ({ page }, testInfo) => {
    const api = await mountProcurementReadoutProbe(page), host = page.locator('#procurement-readout-probe'), volume = page.getByRole('region', { name: 'Offenes Bestellvolumen', exact: true });
    await expect(volume).toContainText('Mehrere Währungen');
    for (const [mode, expected] of [['single', '300,26 USD'], ['mixed', 'Mehrere Währungen'], ['missing', 'Nicht vollständig verfügbar'], ['empty', 'Keine offenen Bestellungen']] as const) {
      await host.evaluate((element, value) => element.dispatchEvent(new CustomEvent('procurement-readout-select', { detail: value })), mode);
      await page.getByRole('button', { name: 'Serverbestand neu laden', exact: true }).click(); await expect(volume).toContainText(expected);
      if (mode === 'missing') {
        await expect(page.getByRole('article', { name: 'Eingangsrechnung RE-USD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true })).toContainText('100,01 · Währung prüfen (not-a-currency)'); await expect(page.getByRole('article', { name: 'Eingangsrechnung RE-NULL-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true })).toContainText('Betrag nicht verfügbar');
        await volume.scrollIntoViewIfNeeded(); await testInfo.attach('procurement-readout-missing', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      }
    }
    await volume.scrollIntoViewIfNeeded(); await testInfo.attach('procurement-readout-empty', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await expect(host).toHaveAttribute('data-changes', '4'); expect(JSON.parse((await host.getAttribute('data-reads'))!).filter((value: string) => value === 'overview')).toHaveLength(4); expect(api.unexpected).toEqual([]);
  });

  for (const role of ['Admin', 'Team'] as const) test(`preserves ${role} central procurement action visibility with currency readouts`, async ({ page }, testInfo) => {
    const api = await mountProcurementReadoutProbe(page, role, true), host = page.locator('#procurement-readout-probe'), order = page.getByRole('article', { name: 'Bestellung BE-USD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true }), invoice = page.getByRole('article', { name: 'Eingangsrechnung RE-USD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true });
    await expect(order.getByRole('button', { name: 'Wareneingang erfassen', exact: true })).toBeEnabled(); await expect(order.getByRole('button', { name: 'Lieferantenrechnung erfassen', exact: true })).toBeEnabled();
    if (role === 'Admin') {
      await expect(invoice.getByRole('button', { name: 'Rechnung freigeben', exact: true })).toHaveCount(0);
      await page.setViewportSize({ width: 390, height: 844 });
      await invoice.getByRole('button', { name: 'Rechnung prüfen', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Rechnungsabgleich · RE-USD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true });
      await expect(dialog.getByRole('button', { name: 'Rechnung freigeben', exact: true })).toBeDisabled();
      await expect(dialog.getByText('Aktueller Vergleich:', { exact: false })).toContainText('Gesperrt');
      await expect(dialog.getByRole('region', { name: 'Änderungen zu früheren Einkaufspreisen' })).toContainText('1 teurer');
      await expect(dialog.getByRole('region', { name: 'Änderungen zu früheren Einkaufspreisen' })).toContainText('20,01 USD');
      expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      await dialog.getByRole('button', { name: 'Preis zur Klärung markieren' }).click();
      await dialog.getByRole('textbox', { name: 'Was soll geklärt werden?' }).fill('Preisstaffel beim Lieferanten erfragen');
      await dialog.getByRole('button', { name: 'Vermerk speichern' }).click();
      await expect(dialog.getByText('Preisklärung offen', { exact: true })).toBeVisible();
      expect(JSON.parse((await host.getAttribute('data-reads'))!)).toContain('clarification:USD:invoice-line');
      await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Als bezahlt markieren', exact: true })).toHaveCount(1);
    }
    else { await expect(page.getByRole('button', { name: 'Rechnung freigeben', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Rechnung ablehnen', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Als bezahlt markieren', exact: true })).toHaveCount(0); }
    await invoice.scrollIntoViewIfNeeded(); await testInfo.attach(`procurement-readout-role-${role}`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await expect(host).toHaveAttribute('data-changes', '0'); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`delivery overview layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('adapts delivery evidence to its available width and preserves filters through resize', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountDeliveryOverviewProbe(page), host = page.locator('#delivery-overview-probe'), region = page.getByRole('region', { name: 'Lieferübersicht', exact: true });
        if (width >= 1100) { await expect(region.getByRole('table')).toBeVisible(); await expect(region.getByRole('list', { name: 'Lieferpositionen', exact: true })).toHaveCount(0); }
        else { await expect(region.getByRole('list', { name: 'Lieferpositionen', exact: true })).toBeVisible(); await expect(region.getByRole('table')).toHaveCount(0); }
        await expect(region.getByRole('status')).toContainText('4 von 4 Positionen'); await expect(region).toContainText('7,625 m'); await expect(region).not.toContainText('98765'); await expect(region).not.toContainText('USD');
        await testInfo.attach(`delivery-overview-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await region.getByLabel('Lieferübersicht durchsuchen', { exact: true }).fill('  BE-WUNSCH  '); await region.getByLabel('Lieferstatus filtern', { exact: true }).selectOption('open'); await expect(region.getByRole('status')).toContainText('1 von 4 Positionen');
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 });
        const card = region.getByRole('article', { name: 'Lieferposition BE-WUNSCH · Montageprofil-WUNSCH-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true }); await expect(card).toBeVisible(); await expect(region.getByRole('table')).toHaveCount(0);
        await expect(region.getByLabel('Lieferübersicht durchsuchen', { exact: true })).toHaveValue('  BE-WUNSCH  '); await expect(region.getByLabel('Lieferstatus filtern', { exact: true })).toHaveValue('open');
        await expect(card).toContainText('Wunschtermin – nicht zugesagt'); await expect(card).toContainText('Wunschtermin überschritten'); await expect(card).toContainText('BestätigtNicht erfasst'); await expect(card).toContainText('Angekommen2,5 m'); await expect(card).toContainText('Offen7,625 m');
        expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const orderedQuantity = card.getByText('10,125 m', { exact: true }); expect(await orderedQuantity.evaluate(element => { const text = element.firstChild!; const range = document.createRange(); range.setStart(text, 0); range.setEnd(text, text.textContent!.indexOf(' ')); return range.getClientRects().length; })).toBe(1);
        await card.getByRole('group', { name: 'Liefermengen', exact: true }).scrollIntoViewIfNeeded(); await testInfo.attach(`delivery-overview-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await host.evaluate(element => element.dispatchEvent(new Event('delivery-overview-check'))); expect(await host.getAttribute('data-after')).toBe(await host.getAttribute('data-original')); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('uses delivery cards inside a narrow owner and keeps wide table scrolling keyboard-accessible', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 850 }); const api = await mountDeliveryOverviewProbe(page), host = page.locator('#delivery-overview-probe'), region = page.getByRole('region', { name: 'Lieferübersicht', exact: true });
    await host.evaluate(element => { element.style.width = '520px'; }); await expect(region.getByRole('list', { name: 'Lieferpositionen', exact: true })).toBeVisible(); await expect(region.getByRole('table')).toHaveCount(0);
    await testInfo.attach('delivery-overview-narrow-owner', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await host.evaluate(element => { element.style.width = '1100px'; }); await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; }); const scroll = region.getByRole('region', { name: 'Lieferpositionen als Tabelle', exact: true });
    await expect(scroll).toBeVisible(); await expect(region.getByRole('list', { name: 'Lieferpositionen', exact: true })).toHaveCount(0); expect(await scroll.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    await scroll.focus(); await page.keyboard.press('ArrowRight'); await expect.poll(async () => scroll.evaluate(element => element.scrollLeft)).toBeGreaterThan(0); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await testInfo.attach('delivery-overview-wide-scroll', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('distinguishes delivery wishes confirmations and invalid quantities through filters and reset', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 850 }); const api = await mountDeliveryOverviewProbe(page), region = page.getByRole('region', { name: 'Lieferübersicht', exact: true }), filter = region.getByLabel('Lieferstatus filtern', { exact: true });
    await filter.selectOption('overdue'); await expect(region.getByRole('status')).toContainText('2 von 4 Positionen'); const cards = region.getByRole('list', { name: 'Lieferpositionen', exact: true }); await expect(cards.getByText('Wunschtermin überschritten', { exact: true })).toBeVisible(); await expect(cards.getByText('Bestätigter Termin überschritten', { exact: true })).toBeVisible();
    await region.getByLabel('Lieferübersicht durchsuchen', { exact: true }).fill('  be-ab  '); await expect(region.getByRole('status')).toContainText('1 von 4 Positionen'); const card = region.getByRole('article'); await expect(card).toContainText('Bestätigt8 m'); await expect(card).toContainText('Angekommen4 m'); await expect(card).toContainText('Offen6 m'); await expect(card).toContainText('Vom Lieferanten bestätigt');
    await testInfo.attach('delivery-overview-filtered', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await region.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).focus(); await page.keyboard.press('Enter'); await expect(region.getByRole('status')).toContainText('4 von 4 Positionen');
    const invalid = region.getByRole('article', { name: 'Lieferposition BE-PRUEFEN · Montageprofil-PRUEFEN-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true }); await expect(invalid).toContainText('Mengen prüfen'); await expect(invalid).toContainText('OffenNicht erfasst'); await expect(invalid).not.toContainText('Vollständig angekommen'); expect(api.unexpected).toEqual([]);
  });

  test('preserves delivery filters across fresh receipt snapshots and separates no match from no source', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 850 }); const api = await mountDeliveryOverviewProbe(page), host = page.locator('#delivery-overview-probe'), region = page.getByRole('region', { name: 'Lieferübersicht', exact: true }), search = region.getByLabel('Lieferübersicht durchsuchen', { exact: true }), filter = region.getByLabel('Lieferstatus filtern', { exact: true });
    await search.fill('BE-WUNSCH'); await filter.selectOption('open'); await expect(region.getByRole('status')).toContainText('1 von 4 Positionen'); await host.evaluate(element => element.dispatchEvent(new CustomEvent('delivery-overview-snapshot', { detail: 'received' })));
    await expect(region.getByRole('status')).toContainText('0 von 4 Positionen'); await expect(region.getByText('Keine passenden Bestellpositionen.', { exact: true })).toBeVisible(); await expect(search).toHaveValue('BE-WUNSCH'); await expect(filter).toHaveValue('open');
    await filter.selectOption('complete'); await expect(region.getByRole('article')).toContainText('Vollständig angekommen'); await expect(region.getByRole('article')).toContainText('Angekommen10,125 m'); await expect(region.getByRole('article')).toContainText('Offen0 m');
    await host.evaluate(element => element.dispatchEvent(new CustomEvent('delivery-overview-snapshot', { detail: 'empty' }))); await expect(region.getByRole('status')).toContainText('0 von 0 Positionen'); await expect(region.getByText('Noch keine Bestellpositionen vorhanden.', { exact: true })).toBeVisible();
    await testInfo.attach('delivery-overview-empty', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); await host.evaluate(element => element.dispatchEvent(new Event('delivery-overview-check'))); expect(await host.getAttribute('data-after')).toBe(await host.getAttribute('data-original')); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`supplier confirmation entry layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps supplier evidence and fixed actions usable through resize and rejected closure', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountSupplierConfirmationProbe(page), host = page.locator('#supplier-confirmation-probe'), dialog = page.getByRole('dialog');
        await expect(dialog).toHaveAttribute('data-dialog-frame'); await expect(dialog.getByRole('heading', { name: 'Lieferantenbestätigung erfassen', exact: true })).toBeVisible();
        await expect(dialog.getByLabel('Bestätigte Bestellrevision', { exact: true }).locator('option')).toHaveCount(2);
        await expect(dialog.getByText('bestellung-werkhalle-nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@example.test', { exact: true }).filter({ visible: true })).toBeVisible();
        await dialog.getByLabel('Lieferanten-Bestätigungsnummer', { exact: true }).fill('AB-MANUELL-77'); await dialog.getByLabel('Hinweis zur Lieferantenbestätigung', { exact: true }).fill('Erste Zeile\nLiefertermin und Beschichtung gemeinsam prüfen.');
        await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = 0; }); await testInfo.attach(`supplier-confirmation-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await dialog.getByRole('button', { name: 'Bestätigung verbindlich erfassen', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0');
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 });
        const notes = dialog.getByLabel('Hinweis zur Lieferantenbestätigung', { exact: true }); await notes.scrollIntoViewIfNeeded(); await expect(notes).toHaveValue('Erste Zeile\nLiefertermin und Beschichtung gemeinsam prüfen.');
        await expect(dialog.getByLabel('Lieferanten-Bestätigungsnummer', { exact: true })).toHaveValue('AB-MANUELL-77'); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Bestätigung verbindlich erfassen', exact: true })).toBeVisible();
        expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await dialog.locator('[data-dialog-body]').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); expect(prompts).toHaveLength(1); await expect(host).toHaveAttribute('data-closed', '0'); await expect(notes).toHaveValue('Erste Zeile\nLiefertermin und Beschichtung gemeinsam prüfen.');
        await testInfo.attach(`supplier-confirmation-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('locks manual supplier confirmation while saving and closes acknowledged success without discard', async ({ page }) => {
    const api = await mountSupplierConfirmationProbe(page, 'pending'), host = page.locator('#supplier-confirmation-probe'), dialog = page.getByRole('dialog');
    await dialog.getByLabel('Bestätigte Bestellrevision', { exact: true }).selectOption('dispatch-2'); await dialog.getByLabel('Lieferanten-Bestätigungsnummer', { exact: true }).fill(' AB-77 '); await dialog.getByLabel('Bestätigter Liefertermin', { exact: true }).fill(''); await dialog.getByLabel('Bestätigter Nettobetrag', { exact: true }).fill('110,50'); await dialog.getByLabel('Bestätigte Währung', { exact: true }).fill('usd'); await dialog.getByLabel('Hinweis zur Lieferantenbestätigung', { exact: true }).fill('Erste Zeile\nZweite Zeile'); await dialog.getByLabel('Lieferantenbestätigung bestätigen', { exact: true }).check();
    await dialog.getByLabel('Lieferanten-Bestätigungsnummer', { exact: true }).focus(); await page.keyboard.press('Enter'); await expect(host).toHaveAttribute('data-writes', '1');
    expect(JSON.parse((await host.getAttribute('data-requests'))!)).toEqual([{ dispatchId: 'dispatch-2', input: { expectedOrderVersion: 7, confirmationNumber: 'AB-77', accepted: true, confirmedExpectedDate: null, confirmedTotalAmount: 110.5, confirmedCurrency: 'USD', notes: 'Erste Zeile\nZweite Zeile', confirmation: 'RECORD_SUPPLIER_CONFIRMATION' } }]);
    await expect(dialog.getByLabel('Hinweis zur Lieferantenbestätigung', { exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape'); await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1');
    await host.evaluate(element => element.dispatchEvent(new Event('supplier-confirmation-acknowledge'))); await expect(dialog.getByRole('status')).toContainText('Lieferantenbestätigung gespeichert');
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  test('retains unconfirmed supplier confirmation without retry across close paths', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 700 }); const api = await mountSupplierConfirmationProbe(page), host = page.locator('#supplier-confirmation-probe'), dialog = page.getByRole('dialog');
    await dialog.getByLabel('Lieferanten-Bestätigungsnummer', { exact: true }).fill('AB-FEHLER'); await dialog.getByLabel('Hinweis zur Lieferantenbestätigung', { exact: true }).fill('Grund erhalten\nOriginal prüfen'); await dialog.getByLabel('Lieferantenbestätigung bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'Bestätigung verbindlich erfassen', exact: true }).click();
    await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('Lieferantenbestätigung nicht bestätigt'); await expect(dialog.getByRole('button', { name: 'Bestätigung verbindlich erfassen', exact: true })).toBeDisabled();
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await page.keyboard.press('Escape');
    expect(prompts).toHaveLength(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByLabel('Hinweis zur Lieferantenbestätigung', { exact: true })).toHaveValue('Grund erhalten\nOriginal prüfen');
    await testInfo.attach('supplier-confirmation-failed', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('keeps supplier confirmation creation unavailable without a dispatched revision', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 850 }); const api = await mountSupplierConfirmationProbe(page, 'network', true), host = page.locator('#supplier-confirmation-probe'), dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Keine versendete oder manuell protokollierte Bestellrevision verfügbar.', { exact: true })).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Bestätigung verbindlich erfassen', exact: true })).toBeDisabled();
    await testInfo.attach('supplier-confirmation-no-dispatch', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '0'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`order date entry layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps the date comparison and fixed actions usable through resize and rejected closure', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountOrderDateProbe(page), host = page.locator('#order-date-probe'), dialog = page.getByRole('dialog'), comparison = dialog.getByRole('group', { name: 'Terminvergleich', exact: true }), reason = dialog.getByLabel('Grund der Lieferterminänderung', { exact: true });
        await expect(dialog).toHaveAttribute('data-dialog-frame'); await expect(reason).toHaveAttribute('aria-required', 'true'); await expect(reason).toHaveAttribute('aria-invalid', 'false'); await expect(comparison).toContainText('10.11.2026');
        await dialog.getByLabel('Neuer erwarteter Liefertermin', { exact: true }).fill('2026-11-17'); await reason.fill('Lieferverzug\nBeschichtung und Baustellenzugang gemeinsam prüfen.'); await expect(comparison).toContainText('17.11.2026');
        await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = 0; }); await testInfo.attach(`order-date-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await dialog.getByRole('button', { name: 'Liefertermin verbindlich ändern', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0');
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); await reason.scrollIntoViewIfNeeded();
        await expect(reason).toHaveValue('Lieferverzug\nBeschichtung und Baustellenzugang gemeinsam prüfen.'); await expect(dialog.getByLabel('Neuer erwarteter Liefertermin', { exact: true })).toHaveValue('2026-11-17'); await expect(comparison).toContainText('10.11.2026'); await expect(comparison).toContainText('17.11.2026');
        await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Liefertermin verbindlich ändern', exact: true })).toBeVisible();
        expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await dialog.locator('[data-dialog-body]').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); expect(prompts).toHaveLength(1); await expect(host).toHaveAttribute('data-closed', '0'); await expect(reason).toHaveValue('Lieferverzug\nBeschichtung und Baustellenzugang gemeinsam prüfen.');
        await testInfo.attach(`order-date-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('locks a pending order date removal and closes acknowledged success without discard', async ({ page }) => {
    const api = await mountOrderDateProbe(page, 'pending'), host = page.locator('#order-date-probe'), dialog = page.getByRole('dialog');
    await dialog.getByLabel('Neuer erwarteter Liefertermin', { exact: true }).fill(''); await expect(dialog.getByRole('group', { name: 'Terminvergleich', exact: true })).toContainText('Termin wird entfernt'); await dialog.getByLabel('Grund der Lieferterminänderung', { exact: true }).fill(' Termin offen\nLieferant prüft neu '); await dialog.getByLabel('Lieferterminänderung bestätigen', { exact: true }).check();
    await dialog.getByRole('button', { name: 'Liefertermin verbindlich ändern', exact: true }).focus(); await page.keyboard.press('Enter'); await expect(host).toHaveAttribute('data-writes', '1'); expect(JSON.parse((await host.getAttribute('data-requests'))!)).toEqual([{ expectedVersion: 7, expectedDate: null, reason: 'Termin offen\nLieferant prüft neu', confirmation: 'CHANGE_ORDER_EXPECTED_DATE' }]);
    for (const label of ['Neuer erwarteter Liefertermin', 'Grund der Lieferterminänderung', 'Lieferterminänderung bestätigen']) await expect(dialog.getByLabel(label, { exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape'); await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-writes', '1'); await expect(host).toHaveAttribute('data-closed', '0');
    await host.evaluate(element => element.dispatchEvent(new Event('order-date-acknowledge'))); await expect(dialog.getByRole('status')).toContainText('Liefertermin geändert'); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  test('retains an unconfirmed order date change without retry across close paths', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 700 }); const api = await mountOrderDateProbe(page), host = page.locator('#order-date-probe'), dialog = page.getByRole('dialog');
    await dialog.getByLabel('Neuer erwarteter Liefertermin', { exact: true }).fill('2026-11-17'); await dialog.getByLabel('Grund der Lieferterminänderung', { exact: true }).fill('Lieferverzug\nNeuen Stand prüfen'); await dialog.getByLabel('Lieferterminänderung bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'Liefertermin verbindlich ändern', exact: true }).click();
    await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('Terminänderung nicht bestätigt'); await expect(dialog.getByRole('button', { name: 'Liefertermin verbindlich ändern', exact: true })).toBeDisabled();
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await page.keyboard.press('Escape'); expect(prompts).toHaveLength(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1');
    await expect(dialog.getByLabel('Neuer erwarteter Liefertermin', { exact: true })).toHaveValue('2026-11-17'); await expect(dialog.getByLabel('Grund der Lieferterminänderung', { exact: true })).toHaveValue('Lieferverzug\nNeuen Stand prüfen'); await testInfo.attach('order-date-failed', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('distinguishes a missing original order date from a confirmed first planned date', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 850 }); const api = await mountOrderDateProbe(page, 'pending', true), host = page.locator('#order-date-probe'), dialog = page.getByRole('dialog'), comparison = dialog.getByRole('group', { name: 'Terminvergleich', exact: true });
    await expect(comparison).toContainText('Nicht hinterlegt'); await expect(comparison).toContainText('Noch kein Termin gewählt'); await expect(comparison).not.toContainText('Termin wird entfernt'); await testInfo.attach('order-date-no-original', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.getByRole('button', { name: 'Liefertermin verbindlich ändern', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0');
    await dialog.getByLabel('Neuer erwarteter Liefertermin', { exact: true }).fill('2026-11-17'); await dialog.getByLabel('Grund der Lieferterminänderung', { exact: true }).fill('Erster geplanter Termin'); await dialog.getByLabel('Lieferterminänderung bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'Liefertermin verbindlich ändern', exact: true }).click();
    await expect(host).toHaveAttribute('data-writes', '1'); expect(JSON.parse((await host.getAttribute('data-requests'))!)).toEqual([{ expectedVersion: 7, expectedDate: '2026-11-17', reason: 'Erster geplanter Termin', confirmation: 'CHANGE_ORDER_EXPECTED_DATE' }]); await host.evaluate(element => element.dispatchEvent(new Event('order-date-acknowledge'))); await expect(dialog.getByRole('status')).toContainText('Liefertermin geändert'); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`order dispatch entry layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps manual dispatch evidence and fixed actions usable through resize and rejected closure', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountOrderDispatchProbe(page), host = page.locator('#order-dispatch-probe'), dialog = page.getByRole('dialog');
        await expect(dialog).toHaveAttribute('data-dialog-frame'); await expect(dialog.getByLabel('PDF-Seitenformat', { exact: true })).toHaveValue('landscape'); await expect(dialog.getByLabel('Empfänger des Bestellversands', { exact: true })).toHaveAttribute('aria-invalid', 'false'); await expect(dialog.getByText('Diese Aktion versendet keine E-Mail.', { exact: false })).toBeVisible();
        await expect(dialog.getByRole('group', { name: 'Erfasster Versandempfänger', exact: true })).toContainText('bestellung-werkhalle-nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@example.test'); await dialog.getByLabel('Versandweg', { exact: true }).selectOption('PORTAL'); await dialog.getByLabel('PDF-Seitenformat', { exact: true }).selectOption('portrait'); await dialog.getByLabel('Notiz zum Bestellversand', { exact: true }).fill('Upload erfolgt\nBestellung und Zeichnung gemeinsam übergeben.');
        await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = 0; }); await testInfo.attach(`order-dispatch-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await dialog.getByRole('button', { name: 'Versand verbindlich protokollieren', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0');
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); const note = dialog.getByLabel('Notiz zum Bestellversand', { exact: true }); await note.scrollIntoViewIfNeeded();
        await expect(note).toHaveValue('Upload erfolgt\nBestellung und Zeichnung gemeinsam übergeben.'); await expect(dialog.getByLabel('Versandweg', { exact: true })).toHaveValue('PORTAL'); await expect(dialog.getByLabel('PDF-Seitenformat', { exact: true })).toHaveValue('portrait'); await expect(dialog.getByRole('group', { name: 'Erfasster Versandempfänger', exact: true })).toContainText('bestellung-werkhalle-nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@example.test');
        await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Versand verbindlich protokollieren', exact: true })).toBeVisible(); expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await dialog.locator('[data-dialog-body]').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); expect(prompts).toHaveLength(1); await expect(host).toHaveAttribute('data-closed', '0'); await expect(note).toHaveValue('Upload erfolgt\nBestellung und Zeichnung gemeinsam übergeben.'); await testInfo.attach(`order-dispatch-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        expect(await host.evaluate(element => localStorage.getItem('bauplan_beta_print_settings') === (element as HTMLElement).dataset.originalPrintSettings)).toBe(true); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('locks a pending manual dispatch recording and closes acknowledged success without discard', async ({ page }) => {
    const api = await mountOrderDispatchProbe(page, 'pending'), host = page.locator('#order-dispatch-probe'), dialog = page.getByRole('dialog');
    await dialog.getByLabel('Versandweg', { exact: true }).selectOption('HANDOVER'); await dialog.getByLabel('Empfänger des Bestellversands', { exact: true }).fill(' Frau Muster · Werkhalle Nord '); await dialog.getByLabel('Notiz zum Bestellversand', { exact: true }).fill(' Übergabe erfolgt\nEmpfang dokumentiert '); await dialog.getByLabel('Bestellversand bestätigen', { exact: true }).check();
    await dialog.getByLabel('Empfänger des Bestellversands', { exact: true }).focus(); await page.keyboard.press('Enter'); await expect(host).toHaveAttribute('data-writes', '1'); expect(JSON.parse((await host.getAttribute('data-requests'))!)).toEqual([{ expectedOrderVersion: 7, channel: 'HANDOVER', recipient: 'Frau Muster · Werkhalle Nord', note: 'Übergabe erfolgt\nEmpfang dokumentiert', orientation: 'landscape', confirmation: 'RECORD_ORDER_DISPATCH' }]);
    for (const label of ['Versandweg', 'Empfänger des Bestellversands', 'Notiz zum Bestellversand', 'PDF-Seitenformat', 'Bestellversand bestätigen']) await expect(dialog.getByLabel(label, { exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape'); await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1'); await host.evaluate(element => element.dispatchEvent(new Event('order-dispatch-acknowledge'))); await expect(dialog.getByRole('status')).toContainText('Versandprotokoll gespeichert');
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  test('retains an unconfirmed manual dispatch recording without retry across close paths', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 700 }); const api = await mountOrderDispatchProbe(page), host = page.locator('#order-dispatch-probe'), dialog = page.getByRole('dialog'); await dialog.getByLabel('Notiz zum Bestellversand', { exact: true }).fill('Versand erfolgt\nServerbestand prüfen'); await dialog.getByLabel('Bestellversand bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'Versand verbindlich protokollieren', exact: true }).click();
    await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('Versandprotokoll nicht bestätigt'); await expect(dialog.getByRole('button', { name: 'Versand verbindlich protokollieren', exact: true })).toBeDisabled();
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await page.keyboard.press('Escape'); expect(prompts).toHaveLength(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByLabel('Notiz zum Bestellversand', { exact: true })).toHaveValue('Versand erfolgt\nServerbestand prüfen');
    await testInfo.attach('order-dispatch-failed', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('keeps a missing manual dispatch recipient neutral until validation and closes unchanged without discard', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 850 }); const api = await mountOrderDispatchProbe(page, 'network', true), host = page.locator('#order-dispatch-probe'), dialog = page.getByRole('dialog'), recipient = dialog.getByLabel('Empfänger des Bestellversands', { exact: true });
    await expect(recipient).toHaveValue(''); await expect(recipient).toHaveAttribute('aria-required', 'true'); await expect(recipient).toHaveAttribute('aria-invalid', 'false'); await expect(dialog.getByRole('group', { name: 'Erfasster Versandempfänger', exact: true })).toContainText('Noch kein Empfänger angegeben'); await testInfo.attach('order-dispatch-no-recipient', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.getByRole('button', { name: 'Versand verbindlich protokollieren', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(recipient).toHaveAttribute('aria-invalid', 'true'); await expect(host).toHaveAttribute('data-writes', '0'); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`order email entry layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps email review and fixed actions usable through resize and rejected closure', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountOrderEmailProbe(page), host = page.locator('#order-email-probe'), dialog = page.getByRole('dialog'), review = dialog.getByRole('group', { name: 'Versandangaben prüfen', exact: true });
        await expect(dialog).toHaveAttribute('data-dialog-frame'); await expect(dialog.getByLabel('PDF-Seitenformat', { exact: true })).toHaveValue('landscape'); await expect(dialog.getByText('Ein gespeicherter Versandauftrag ist noch keine bestätigte Zustellung.', { exact: false })).toBeVisible(); await expect(review).toContainText('bestellung-werkhalle-nord-1234567890-abcdefghijklmnopqrstuvwxyz@example.test'); await expect(review).toContainText('Bestellung BE-EMAIL-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ – Revision 7');
        await dialog.getByLabel('E-Mail-Betreff', { exact: true }).fill('Bestellung · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ'); await dialog.getByLabel('PDF-Seitenformat', { exact: true }).selectOption('portrait'); await dialog.getByLabel('E-Mail-Begleitnotiz', { exact: true }).fill('Bitte bestätigen\nBestellung und Zeichnung gemeinsam prüfen.'); await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = 0; }); await testInfo.attach(`order-email-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await dialog.getByRole('button', { name: 'PDF erstellen und Versand beauftragen', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0');
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); const note = dialog.getByLabel('E-Mail-Begleitnotiz', { exact: true }); await note.scrollIntoViewIfNeeded();
        await expect(note).toHaveValue('Bitte bestätigen\nBestellung und Zeichnung gemeinsam prüfen.'); await expect(dialog.getByLabel('E-Mail-Empfänger', { exact: true })).toHaveValue('BESTELLUNG-WERKHALLE-NORD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@Example.TEST'); await expect(dialog.getByLabel('E-Mail-Betreff', { exact: true })).toHaveValue('Bestellung · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ'); await expect(dialog.getByLabel('PDF-Seitenformat', { exact: true })).toHaveValue('portrait'); await expect(review).toContainText('bestellung-werkhalle-nord-1234567890-abcdefghijklmnopqrstuvwxyz@example.test');
        await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible(); await expect(dialog.getByRole('button', { name: 'PDF erstellen und Versand beauftragen', exact: true })).toBeVisible(); expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await dialog.locator('[data-dialog-body]').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); expect(prompts).toHaveLength(1); await expect(host).toHaveAttribute('data-closed', '0'); await expect(note).toHaveValue('Bitte bestätigen\nBestellung und Zeichnung gemeinsam prüfen.'); await testInfo.attach(`order-email-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(await host.evaluate(element => localStorage.getItem('bauplan_beta_print_settings') === (element as HTMLElement).dataset.originalPrintSettings)).toBe(true); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('locks a pending order email request and closes acknowledged queueing without claiming delivery', async ({ page }) => {
    const api = await mountOrderEmailProbe(page, 'pending'), host = page.locator('#order-email-probe'), dialog = page.getByRole('dialog'); await dialog.getByLabel('E-Mail-Empfänger', { exact: true }).fill(' Einkauf@Example.TEST '); await dialog.getByLabel('E-Mail-Betreff', { exact: true }).fill(''); await expect(dialog.getByRole('group', { name: 'Versandangaben prüfen', exact: true })).toContainText('Wird aus der Bestellung ergänzt'); await dialog.getByLabel('E-Mail-Begleitnotiz', { exact: true }).fill(' Bitte bestätigen\nZeichnung prüfen '); await dialog.getByLabel('E-Mail-Versand bestätigen', { exact: true }).check();
    await dialog.getByLabel('E-Mail-Empfänger', { exact: true }).focus(); await page.keyboard.press('Enter'); await expect(host).toHaveAttribute('data-writes', '1'); const requests = JSON.parse((await host.getAttribute('data-requests'))!); expect(requests).toEqual([{ expectedOrderVersion: 7, idempotencyKey: expect.any(String), recipient: 'einkauf@example.test', note: 'Bitte bestätigen\nZeichnung prüfen', orientation: 'landscape', confirmation: 'QUEUE_ORDER_EMAIL' }]); expect(requests[0].idempotencyKey).toMatch(/^(?:[0-9a-f-]{36}|email-\d+-[0-9a-f]{32})$/);
    for (const label of ['E-Mail-Empfänger', 'E-Mail-Betreff', 'E-Mail-Begleitnotiz', 'PDF-Seitenformat', 'E-Mail-Versand bestätigen']) await expect(dialog.getByLabel(label, { exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape'); await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1'); await host.evaluate(element => element.dispatchEvent(new Event('order-email-acknowledge'))); const status = dialog.getByRole('status'); await expect(status).toContainText('Versandauftrag gespeichert'); await expect(status).not.toContainText('E-Mail gesendet'); await expect(status).not.toContainText('zugestellt');
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  test('retains an unconfirmed order email request without retry across close paths', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 700 }); const api = await mountOrderEmailProbe(page), host = page.locator('#order-email-probe'), dialog = page.getByRole('dialog'); await dialog.getByLabel('E-Mail-Begleitnotiz', { exact: true }).fill('Bitte bestätigen\nServerbestand prüfen'); await dialog.getByLabel('E-Mail-Versand bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'PDF erstellen und Versand beauftragen', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('Versandauftrag nicht bestätigt'); await expect(dialog.getByRole('button', { name: 'PDF erstellen und Versand beauftragen', exact: true })).toBeDisabled();
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await page.keyboard.press('Escape'); expect(prompts).toHaveLength(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByLabel('E-Mail-Begleitnotiz', { exact: true })).toHaveValue('Bitte bestätigen\nServerbestand prüfen'); await testInfo.attach('order-email-failed', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('keeps a missing order email recipient neutral until validation and closes unchanged without discard', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 850 }); const api = await mountOrderEmailProbe(page, 'network', true), host = page.locator('#order-email-probe'), dialog = page.getByRole('dialog'), recipient = dialog.getByLabel('E-Mail-Empfänger', { exact: true }); await expect(recipient).toHaveValue(''); await expect(recipient).toHaveAttribute('aria-required', 'true'); await expect(recipient).toHaveAttribute('aria-invalid', 'false'); await expect(dialog.getByRole('group', { name: 'Versandangaben prüfen', exact: true })).toContainText('Noch kein Empfänger angegeben'); await testInfo.attach('order-email-no-recipient', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.getByRole('button', { name: 'PDF erstellen und Versand beauftragen', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(recipient).toHaveAttribute('aria-invalid', 'true'); await expect(host).toHaveAttribute('data-writes', '0'); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe(`order amendment entry layout ${width}px touch=${touch}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps amendment positions precision and fixed actions usable through resize and rejected closure', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountOrderAmendmentProbe(page), host = page.locator('#order-amendment-probe'), dialog = page.getByRole('dialog'), quantity = dialog.getByLabel('Neue Bestellmenge Träger · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', { exact: true }), price = dialog.getByLabel('Neuer Bestellpreis Platte', { exact: true }), reason = dialog.getByLabel('Grund des Bestellnachtrags', { exact: true });
        await expect(dialog).toHaveAttribute('data-dialog-frame'); await expect(dialog.getByRole('region', { name: 'Bestellposition 1: Träger · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', exact: true })).toContainText('25.1234 EUR'); await expect(reason).toHaveAttribute('aria-required', 'true'); await expect(reason).toHaveAttribute('aria-invalid', 'false');
        await quantity.fill('2,5'); await price.fill('10,1256'); await reason.fill('Aufmaß korrigiert\nBeschichtung und Montage gemeinsam prüfen.'); await expect(dialog.getByRole('region', { name: 'Bestellwert-Vorschau', exact: true })).toContainText('117,44'); await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = 0; }); await testInfo.attach(`order-amendment-${width}-${touch}-light`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await dialog.getByRole('button', { name: 'Bestellnachtrag verbindlich speichern', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0'); await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); await reason.scrollIntoViewIfNeeded();
        await expect(quantity).toHaveValue('2,5'); await expect(price).toHaveValue('10,1256'); await expect(reason).toHaveValue('Aufmaß korrigiert\nBeschichtung und Montage gemeinsam prüfen.'); await expect(dialog.getByRole('region', { name: 'Bestellwert-Vorschau', exact: true })).toContainText('117,44'); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Bestellnachtrag verbindlich speichern', exact: true })).toBeVisible();
        expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await dialog.locator('[data-dialog-body]').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); expect(prompts).toHaveLength(1); await expect(host).toHaveAttribute('data-closed', '0'); await expect(price).toHaveValue('10,1256'); await testInfo.attach(`order-amendment-${width}-${touch}-dark`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await host.evaluate(element => element.dispatchEvent(new Event('order-amendment-check'))); expect(await host.getAttribute('data-after')).toBe(await host.getAttribute('data-original')); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('locks a pending order amendment and preserves every line and exact input precision', async ({ page }) => {
    const api = await mountOrderAmendmentProbe(page, 'pending'), host = page.locator('#order-amendment-probe'), dialog = page.getByRole('dialog'), quantity = dialog.getByLabel('Neue Bestellmenge Träger · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', { exact: true }); await quantity.fill('2,5'); await dialog.getByLabel('Neuer Bestellpreis Platte', { exact: true }).fill('10,1256'); await dialog.getByLabel('Grund des Bestellnachtrags', { exact: true }).fill(' Aufmaß korrigiert\nBeschichtung ergänzt '); await dialog.getByLabel('Bestellnachtrag bestätigen', { exact: true }).check(); await quantity.focus(); await page.keyboard.press('Enter'); await expect(host).toHaveAttribute('data-writes', '1');
    expect(JSON.parse((await host.getAttribute('data-requests'))!)).toEqual([{ expectedVersion: 7, reason: 'Aufmaß korrigiert\nBeschichtung ergänzt', confirmation: 'AMEND_PURCHASE_ORDER', lines: [{ purchaseOrderLineId: 'amendment-line-1', quantity: 2.5, unitPrice: 25.1234 }, { purchaseOrderLineId: 'amendment-line-2', quantity: 5, unitPrice: 10.1256 }, ...Array.from({ length: 4 }, (_, index) => ({ purchaseOrderLineId: `amendment-line-${index + 3}`, quantity: 1, unitPrice: 1 }))] }]);
    await expect(quantity).toBeDisabled(); await expect(dialog.getByLabel('Neuer Bestellpreis Platte', { exact: true })).toBeDisabled(); await expect(dialog.getByLabel('Grund des Bestellnachtrags', { exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); await page.keyboard.press('Escape'); await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-writes', '1'); await expect(host).toHaveAttribute('data-closed', '0');
    await host.evaluate(element => element.dispatchEvent(new Event('order-amendment-acknowledge'))); await expect(dialog.getByRole('status')).toContainText('Bestellnachtrag gespeichert'); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  test('retains an unconfirmed order amendment without retry across close paths', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 700 }); const api = await mountOrderAmendmentProbe(page), host = page.locator('#order-amendment-probe'), dialog = page.getByRole('dialog'); await dialog.getByLabel('Neue Bestellmenge Träger · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ', { exact: true }).fill('2,5'); await dialog.getByLabel('Grund des Bestellnachtrags', { exact: true }).fill('Aufmaß korrigiert\nServerbestand prüfen'); await dialog.getByLabel('Bestellnachtrag bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'Bestellnachtrag verbindlich speichern', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('Bestellnachtrag nicht bestätigt'); await expect(dialog.getByRole('button', { name: 'Bestellnachtrag verbindlich speichern', exact: true })).toBeDisabled();
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await page.keyboard.press('Escape'); expect(prompts).toHaveLength(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByLabel('Grund des Bestellnachtrags', { exact: true })).toHaveValue('Aufmaß korrigiert\nServerbestand prüfen'); await testInfo.attach('order-amendment-failed', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('keeps an empty order amendment unbookable without inventing a zero preview', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 850 }); const api = await mountOrderAmendmentProbe(page, 'network', true), host = page.locator('#order-amendment-probe'), dialog = page.getByRole('dialog'); await expect(dialog.getByText('Keine Bestellpositionen vorhanden.', { exact: true })).toBeVisible(); await expect(dialog.getByRole('region', { name: 'Bestellwert-Vorschau', exact: true })).toContainText('Keine Vorschau verfügbar'); await expect(dialog.getByRole('region', { name: 'Bestellwert-Vorschau', exact: true })).not.toContainText('0,00'); await expect(dialog.getByRole('button', { name: 'Bestellnachtrag verbindlich speichern', exact: true })).toBeDisabled(); await testInfo.attach('order-amendment-empty', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await expect(dialog.getByLabel('Grund des Bestellnachtrags', { exact: true })).toBeDisabled(); await expect(dialog.getByLabel('Bestellnachtrag bestätigen', { exact: true })).toBeDisabled(); await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-writes', '0'); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe('follow-up entry layout ' + width + 'px touch=' + touch, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps full selected articles and precise additional positions usable through resize and rejected closure', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountFollowUpOrderProbe(page), host = page.locator('#follow-up-order-probe'), dialog = page.getByRole('dialog'), reason = dialog.getByLabel('Grund der Nachbestellung', { exact: true }), notes = dialog.getByLabel('Nachbestellung Notiz', { exact: true });
        await expect(dialog).toHaveAttribute('data-dialog-frame'); await expect(reason).toHaveAttribute('aria-required', 'true'); await expect(reason).toHaveAttribute('aria-invalid', 'false'); await expect(dialog.getByRole('region', { name: 'Nachbestellwert-Vorschau', exact: true })).toContainText('Positionen vervollständigen');
        await dialog.getByLabel('Nachbestellung Artikel 1', { exact: true }).selectOption('follow-item-1'); await dialog.getByLabel('Nachbestellung Menge 1', { exact: true }).fill('2,125'); await dialog.getByRole('button', { name: 'Position hinzufügen', exact: true }).click(); await dialog.getByLabel('Nachbestellung Artikel 2', { exact: true }).selectOption('follow-item-2'); await dialog.getByLabel('Nachbestellung Menge 2', { exact: true }).fill('3'); await reason.fill('Zusatzbedarf\nBeschichtung und Montage gemeinsam prüfen.'); await notes.fill('Werkhalle Nord\nVor Anlieferung anrufen'); await dialog.getByLabel('Nachbestellung Liefertermin', { exact: true }).fill('2026-11-15'); await dialog.getByLabel('Nachbestellung Priorität', { exact: true }).selectOption('HIGH');
        const selected = dialog.getByRole('group', { name: 'Ausgewählter Artikel 1', exact: true }); await expect(selected).toContainText('Träger · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ'); await expect(selected).toContainText('MAT-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ'); await expect(dialog.getByLabel('Nachbestellung Nettopreis 1', { exact: true })).toHaveValue('12.5678'); await expect(dialog.getByRole('region', { name: 'Nachbestellwert-Vorschau', exact: true })).toContainText('42,08');
        await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = 0; }); await testInfo.attach('follow-up-order-' + width + '-' + touch + '-light', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await dialog.getByRole('button', { name: 'Nachbestellung zur Freigabe anlegen', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0'); await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); await notes.scrollIntoViewIfNeeded();
        await expect(dialog.getByLabel('Nachbestellung Menge 1', { exact: true })).toHaveValue('2,125'); await expect(dialog.getByLabel('Nachbestellung Nettopreis 2', { exact: true })).toHaveValue('5.1256'); await expect(reason).toHaveValue('Zusatzbedarf\nBeschichtung und Montage gemeinsam prüfen.'); await expect(notes).toHaveValue('Werkhalle Nord\nVor Anlieferung anrufen'); await expect(dialog.getByLabel('Nachbestellung Liefertermin', { exact: true })).toHaveValue('2026-11-15'); await expect(dialog.getByLabel('Nachbestellung Priorität', { exact: true })).toHaveValue('HIGH'); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Nachbestellung zur Freigabe anlegen', exact: true })).toBeVisible();
        expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await dialog.locator('[data-dialog-body]').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); expect(prompts).toHaveLength(1); await expect(host).toHaveAttribute('data-closed', '0'); await expect(notes).toHaveValue('Werkhalle Nord\nVor Anlieferung anrufen'); await testInfo.attach('follow-up-order-' + width + '-' + touch + '-dark', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await host.evaluate(element => element.dispatchEvent(new Event('follow-up-order-check'))); expect(await host.getAttribute('data-after')).toBe(await host.getAttribute('data-original')); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('locks a pending follow-up and preserves exact additional lines with the source revision', async ({ page }) => {
    const api = await mountFollowUpOrderProbe(page, 'pending'), host = page.locator('#follow-up-order-probe'), dialog = page.getByRole('dialog'), quantity = dialog.getByLabel('Nachbestellung Menge 1', { exact: true }); await dialog.getByLabel('Nachbestellung Artikel 1', { exact: true }).selectOption('follow-item-1'); await quantity.fill('2,125'); await dialog.getByRole('button', { name: 'Position hinzufügen', exact: true }).click(); await dialog.getByLabel('Nachbestellung Artikel 2', { exact: true }).selectOption('follow-item-2'); await dialog.getByLabel('Nachbestellung Menge 2', { exact: true }).fill('3'); await dialog.getByLabel('Grund der Nachbestellung', { exact: true }).fill(' Zusatzbedarf\nMontage ergänzt '); await dialog.getByLabel('Nachbestellung Notiz', { exact: true }).fill(' Tor 3\nAnrufen '); await dialog.getByLabel('Nachbestellung Liefertermin', { exact: true }).fill('2026-11-15'); await dialog.getByLabel('Nachbestellung Priorität', { exact: true }).selectOption('HIGH'); await dialog.getByLabel('Nachbestellung bestätigen', { exact: true }).check(); await quantity.focus(); await page.keyboard.press('Enter'); await expect(host).toHaveAttribute('data-writes', '1');
    expect(JSON.parse((await host.getAttribute('data-requests'))!)).toEqual([{ expectedVersion: 7, reason: 'Zusatzbedarf\nMontage ergänzt', confirmation: 'CREATE_FOLLOW_UP_ORDER', expectedDate: '2026-11-15', priority: 'HIGH', notes: 'Tor 3\nAnrufen', lines: [{ inventoryItemId: 'follow-item-1', quantity: 2.125, unitPrice: 12.5678 }, { inventoryItemId: 'follow-item-2', quantity: 3, unitPrice: 5.1256 }] }]);
    for (const label of ['Nachbestellung Artikel 1', 'Nachbestellung Menge 1', 'Nachbestellung Nettopreis 2', 'Grund der Nachbestellung', 'Nachbestellung Notiz', 'Nachbestellung Priorität', 'Nachbestellung Liefertermin']) await expect(dialog.getByLabel(label, { exact: true })).toBeDisabled(); for (const name of ['Position hinzufügen', 'Position 1 entfernen', 'Position 2 entfernen', 'Schließen', 'Dialog schließen']) await expect(dialog.getByRole('button', { name, exact: true })).toBeDisabled(); await page.keyboard.press('Escape'); await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-writes', '1'); await expect(host).toHaveAttribute('data-closed', '0');
    await host.evaluate(element => element.dispatchEvent(new Event('follow-up-order-acknowledge'))); await expect(dialog.getByRole('status')).toContainText('Nachbestellung angelegt'); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  test('retains an unconfirmed follow-up without retry across close paths', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 700 }); const api = await mountFollowUpOrderProbe(page), host = page.locator('#follow-up-order-probe'), dialog = page.getByRole('dialog'); await dialog.getByLabel('Nachbestellung Artikel 1', { exact: true }).selectOption('follow-item-1'); await dialog.getByLabel('Nachbestellung Menge 1', { exact: true }).fill('2,125'); await dialog.getByLabel('Grund der Nachbestellung', { exact: true }).fill('Zusatzbedarf\nServerbestand prüfen'); await dialog.getByLabel('Nachbestellung Notiz', { exact: true }).fill('Tor 3\nAnrufen'); await dialog.getByLabel('Nachbestellung bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'Nachbestellung zur Freigabe anlegen', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('Nachbestellung nicht bestätigt'); await expect(dialog.getByRole('button', { name: 'Nachbestellung zur Freigabe anlegen', exact: true })).toBeDisabled();
    const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await page.keyboard.press('Escape'); expect(prompts).toHaveLength(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByLabel('Nachbestellung Menge 1', { exact: true })).toHaveValue('2,125'); await expect(dialog.getByLabel('Nachbestellung Notiz', { exact: true })).toHaveValue('Tor 3\nAnrufen'); await testInfo.attach('follow-up-order-failed', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('keeps a follow-up without inventory unavailable and cleanly closable', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 900, height: 850 }); const api = await mountFollowUpOrderProbe(page, 'network', true), host = page.locator('#follow-up-order-probe'), dialog = page.getByRole('dialog'); await expect(dialog.getByText('Keine Artikel im zentralen Serverbestand verfügbar.', { exact: true })).toBeVisible(); await expect(dialog.getByRole('region', { name: 'Nachbestellwert-Vorschau', exact: true })).toContainText('Keine Vorschau verfügbar'); for (const label of ['Nachbestellung Artikel 1', 'Nachbestellung Menge 1', 'Grund der Nachbestellung', 'Nachbestellung bestätigen']) await expect(dialog.getByLabel(label, { exact: true })).toBeDisabled(); await expect(dialog.getByRole('button', { name: 'Nachbestellung zur Freigabe anlegen', exact: true })).toBeDisabled(); await testInfo.attach('follow-up-order-no-inventory', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-writes', '0'); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
  });

  for (const kind of ['cancel', 'reject'] as const) {
    const config = kind === 'cancel'
      ? { title: 'Bestellung stornieren', label: 'Stornogrund', check: 'Bestellstorno bestätigen', action: 'Bestellung verbindlich stornieren', success: 'Bestellung storniert', confirmation: 'CANCEL_PURCHASE_ORDER', consequence: 'Folgen des Stornos' }
      : { title: 'Bestellanforderung ablehnen', label: 'Bestellablehnungsgrund', check: 'Bestellablehnung bestätigen', action: 'Bestellanforderung verbindlich ablehnen', success: 'Bestellanforderung abgelehnt', confirmation: 'REJECT_PURCHASE_ORDER', consequence: 'Folgen der Ablehnung' };
    for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
      test.describe('order decision entry layout ' + kind + ' ' + width + 'px touch=' + touch, () => {
        test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
        test('keeps consequences multiline input and destructive actions readable through resize and rejected closure', async ({ page }, testInfo) => {
          const errors: string[] = []; page.on('pageerror', error => errors.push(error.message)); const api = await mountOrderDecisionProbe(page, kind), host = page.locator('#order-decision-probe'), dialog = page.getByRole('dialog', { name: config.title, exact: true }), body = dialog.locator('[data-dialog-body]'), reason = dialog.getByLabel(config.label, { exact: true }), action = dialog.getByRole('button', { name: config.action, exact: true });
          await expect(dialog).toHaveAttribute('data-dialog-frame'); expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(Math.min(576, width - 16) + 1); await expect(dialog).toContainText('Revision 7'); await expect(dialog.getByRole('region', { name: 'Folgen der Aktion', exact: true })).toContainText(config.consequence); await expect(reason).toHaveAttribute('aria-required', 'true'); await expect(reason).toHaveAttribute('aria-invalid', 'false'); expect(await action.evaluate(element => !element.closest('[data-dialog-body]') && Boolean((element as HTMLButtonElement).form))).toBe(true);
          await reason.fill('Bedarf entfallen\nAuftraggeber und Baustelle Nord geprüft.\nReferenz-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ'); await body.evaluate(element => { element.scrollTop = 0; }); await testInfo.attach('order-decision-' + kind + '-' + width + '-' + touch + '-light', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
          await action.click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(host).toHaveAttribute('data-writes', '0'); await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 }); await reason.scrollIntoViewIfNeeded();
          await expect(reason).toHaveValue('Bedarf entfallen\nAuftraggeber und Baustelle Nord geprüft.\nReferenz-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ'); await expect(action).toBeVisible(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible(); await expect.poll(async () => body.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(100);
          expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await body.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
          const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); expect(prompts).toHaveLength(1); await expect(host).toHaveAttribute('data-closed', '0'); await expect(reason).toHaveValue('Bedarf entfallen\nAuftraggeber und Baustelle Nord geprüft.\nReferenz-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ'); await testInfo.attach('order-decision-' + kind + '-' + width + '-' + touch + '-dark', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
          await host.evaluate(element => element.dispatchEvent(new Event('order-decision-check'))); expect(await host.getAttribute('data-after')).toBe(await host.getAttribute('data-original')); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
        });
      });
    }

    test('order decision pending ' + kind + ' preserves revision reason and a single confirmed write', async ({ page }) => {
      const api = await mountOrderDecisionProbe(page, kind, 'pending'), host = page.locator('#order-decision-probe'), dialog = page.getByRole('dialog', { name: config.title, exact: true }), action = dialog.getByRole('button', { name: config.action, exact: true }); await dialog.getByLabel(config.label, { exact: true }).fill(' Bedarf entfallen\nBaustelle Nord geprüft '); await dialog.getByLabel(config.check, { exact: true }).check(); await action.focus(); await page.keyboard.press('Enter'); await expect(host).toHaveAttribute('data-writes', '1');
      expect(JSON.parse((await host.getAttribute('data-requests'))!)).toEqual([{ expectedVersion: 7, reason: 'Bedarf entfallen\nBaustelle Nord geprüft', confirmation: config.confirmation }]); await expect(dialog.getByLabel(config.label, { exact: true })).toBeDisabled(); await expect(dialog.getByLabel(config.check, { exact: true })).toBeDisabled(); for (const name of ['Schließen', 'Dialog schließen']) await expect(dialog.getByRole('button', { name, exact: true })).toBeDisabled(); await page.keyboard.press('Escape'); await dialog.locator('form').evaluate(element => (element as HTMLFormElement).requestSubmit()); await expect(host).toHaveAttribute('data-writes', '1'); await expect(host).toHaveAttribute('data-closed', '0'); await expect(dialog.getByLabel(config.label, { exact: true })).toHaveValue(' Bedarf entfallen\nBaustelle Nord geprüft ');
      await host.evaluate(element => element.dispatchEvent(new Event('order-decision-acknowledge'))); await expect(dialog.getByRole('status')).toContainText(config.success); const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
    });

    test('order decision unconfirmed ' + kind + ' retains reviewed input through every close path without retry', async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 390, height: 700 }); const api = await mountOrderDecisionProbe(page, kind), host = page.locator('#order-decision-probe'), dialog = page.getByRole('dialog', { name: config.title, exact: true }); await dialog.getByLabel(config.label, { exact: true }).fill('Bedarf entfallen\nServerbestand prüfen'); await dialog.getByLabel(config.check, { exact: true }).check(); await dialog.getByRole('button', { name: config.action, exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('nicht bestätigt'); await expect(dialog.getByRole('button', { name: config.action, exact: true })).toBeDisabled();
      const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await page.keyboard.press('Escape'); expect(prompts).toHaveLength(3); await expect(host).toHaveAttribute('data-closed', '0'); await expect(host).toHaveAttribute('data-writes', '1'); await expect(dialog.getByLabel(config.label, { exact: true })).toHaveValue('Bedarf entfallen\nServerbestand prüfen'); await testInfo.attach('order-decision-' + kind + '-failed', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
    });

    test('order decision pristine ' + kind + ' stays neutral and closes without a false discard prompt', async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 900, height: 850 }); const api = await mountOrderDecisionProbe(page, kind), host = page.locator('#order-decision-probe'), dialog = page.getByRole('dialog', { name: config.title, exact: true }); await expect(dialog.getByLabel(config.label, { exact: true })).toHaveValue(''); await expect(dialog.getByLabel(config.label, { exact: true })).toHaveAttribute('aria-invalid', 'false'); await expect(dialog.getByRole('alert')).toHaveCount(0); await testInfo.attach('order-decision-' + kind + '-pristine', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
      const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); }); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(host).toHaveAttribute('data-closed', '1'); await expect(host).toHaveAttribute('data-writes', '0'); expect(prompts).toEqual([]); expect(api.unexpected).toEqual([]);
    });
  }


  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe('company onboarding layout ' + width + 'px touch=' + touch, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps own company logo review and actions readable through resize and rejected closure', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = await mountCompanyOnboardingProbe(page), dialog = await fillOnboardingCompany(page);
        const portal = dialog.getByRole('link', { name: 'Offizielles Registerportal öffnen', exact: true });
        await expect(portal).toHaveAttribute('href', 'https://www.handelsregister.de/rp_web/welcome.xhtml');
        await expect(portal).toHaveAttribute('rel', 'noopener noreferrer');
        await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
        await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
        await chooseOnboardingLogo(page);
        await dialog.getByLabel('Registerangaben und Dokumentenfuß (optional)', { exact: true }).fill('Testfirma · Registerangaben vor Verwendung prüfen');
        await dialog.getByRole('combobox', { name: 'Standard-Seitenformat', exact: true }).selectOption('landscape');
        await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = 0; });
        if (width === 320) await dialog.getByAltText('Vorschau Ihres Firmenlogos', { exact: true }).scrollIntoViewIfNeeded();
        await testInfo.attach('company-onboarding-' + width + '-' + touch + '-logo-light', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
        const review = dialog.getByRole('region', { name: 'Firmenangaben vor dem Abschluss', exact: true });
        await expect(review).toContainText('Montageweg 17 · Werkhalle Nord'); await expect(review).toContainText('34117 Kassel'); await expect(review).toContainText('Querformat');
        await expect(dialog.getByAltText('Firmenlogo vor dem Abschluss', { exact: true })).toBeVisible();
        const action = dialog.getByRole('button', { name: 'Einrichtung abschließen', exact: true }); await expect(action).toBeDisabled();
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; });
        await page.setViewportSize({ width: 320, height: 480 });
        const body = dialog.locator('[data-dialog-body]');
        await review.scrollIntoViewIfNeeded();
        await expect.poll(async () => body.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(100);
        for (const name of ['Später', 'Zurück', 'Einrichtung abschließen']) await expect(dialog.getByRole('button', { name, exact: true })).toBeVisible();
        expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
        expect(await body.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const prompts: string[] = []; page.on('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); });
        await dialog.getByRole('button', { name: 'Später', exact: true }).click(); expect(prompts).toHaveLength(1); await expect(dialog).toBeVisible();
        expect(await page.evaluate(() => localStorage.getItem('bauplan_first_setup:onboarding-firm-a'))).toBeNull();
        await dialog.getByAltText('Firmenlogo vor dem Abschluss', { exact: true }).scrollIntoViewIfNeeded();
        await testInfo.attach('company-onboarding-' + width + '-' + touch + '-review-dark', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('company onboarding saves reviewed local data and restores the own completed company', async ({ page }, testInfo) => {
    const api = await mountCompanyOnboardingProbe(page), dialog = await fillOnboardingCompany(page, 'Werkstatt A GmbH');
    await dialog.getByRole('button', { name: 'Weiter', exact: true }).click(); await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
    const logo = await chooseOnboardingLogo(page); await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
    await dialog.getByLabel('Firmenangaben und Logo bestätigen', { exact: true }).check();
    await dialog.getByRole('region', { name: 'Firmenangaben vor dem Abschluss', exact: true }).locator('strong').scrollIntoViewIfNeeded();
    await testInfo.attach('company-onboarding-reviewed-local', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await page.evaluate(() => localStorage.removeItem('bauplan_onboarding_completed'));
    await dialog.getByRole('button', { name: 'Einrichtung abschließen', exact: true }).click(); await expect(dialog).toHaveCount(0);
    const data = await page.evaluate(() => ({ marker: localStorage.getItem('bauplan_first_setup:onboarding-firm-a'), profile: JSON.parse(localStorage.getItem('bauplan_first_setup:onboarding-firm-a:profile') || '{}'), print: JSON.parse(localStorage.getItem('bauplan_beta_print_settings') || '{}'), billing: JSON.parse(localStorage.getItem('bauplan_beta_billing_profile') || '{}'), owner: localStorage.getItem('bauplan_organization_profile_owner'), legacy: localStorage.getItem('bauplan_onboarding_completed') }));
    expect(data.marker).toBe('complete'); expect(data.profile.name).toBe('Werkstatt A GmbH'); expect(data.profile.logoUrl).toBe(logo); expect(data.print.logoDataUrl).toBe(logo); expect(data.billing.supplierName).toBe('Werkstatt A GmbH'); expect(data.billing.supplierAddress).toBe('Montageweg 17 · Werkhalle Nord\n34117 Kassel'); expect(data.owner).toBe('org:onboarding-firm-a'); expect(data.legacy).toBeNull();
    await page.locator('#company-onboarding-probe').evaluate(element => element.dispatchEvent(new CustomEvent('company-onboarding-switch', { detail: 'a' })));
    await expect(dialog).toHaveCount(0); expect(api.unexpected).toEqual([]);
  });

  test('company onboarding isolates logos letterheads and payment notes through A B A account changes', async ({ page }, testInfo) => {
    const api = await mountCompanyOnboardingProbe(page), dialog = await fillOnboardingCompany(page, 'Werkstatt A GmbH');
    await dialog.getByRole('button', { name: 'Weiter', exact: true }).click(); await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
    const logo = await chooseOnboardingLogo(page); await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
    await dialog.getByLabel('Firmenangaben und Logo bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'Einrichtung abschließen', exact: true }).click(); await expect(dialog).toHaveCount(0);
    await page.evaluate(logo => {
      const print = JSON.parse(localStorage.getItem('bauplan_beta_print_settings') || '{}'); print.letterhead = 'Eigener Briefkopf Firma A'; print.letterheadBackground = { name: 'Briefpapier Firma A', dataUrl: logo, widthMm: 210, heightMm: 297 }; localStorage.setItem('bauplan_beta_print_settings', JSON.stringify(print));
      const billing = JSON.parse(localStorage.getItem('bauplan_beta_billing_profile') || '{}'); billing.paymentNote = 'Zahlung nur an Firma A'; localStorage.setItem('bauplan_beta_billing_profile', JSON.stringify(billing));
    }, logo);
    const host = page.locator('#company-onboarding-probe');
    await host.evaluate(element => element.dispatchEvent(new CustomEvent('company-onboarding-switch', { detail: 'b' })));
    await expect(dialog.getByLabel('Firmenname einschließlich Rechtsform *', { exact: true })).toHaveValue('');
    await expect(dialog).not.toContainText('Werkstatt A GmbH'); await testInfo.attach('company-onboarding-second-company-empty', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    await fillOnboardingCompany(page, 'Bauunternehmen B GmbH'); await dialog.getByRole('button', { name: 'Weiter', exact: true }).click(); await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
    await expect(dialog.getByAltText('Vorschau Ihres Firmenlogos', { exact: true })).toHaveCount(0); await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
    await dialog.getByLabel('Firmenangaben und Logo bestätigen', { exact: true }).check(); await dialog.getByRole('button', { name: 'Einrichtung abschließen', exact: true }).click(); await expect(dialog).toHaveCount(0);
    let current = await page.evaluate(() => ({ print: JSON.parse(localStorage.getItem('bauplan_beta_print_settings') || '{}'), billing: JSON.parse(localStorage.getItem('bauplan_beta_billing_profile') || '{}') }));
    expect(current.print.logoDataUrl).toBe(''); expect(current.print.letterheadBackground).toBeUndefined(); expect(current.print.letterhead).toContain('Bauunternehmen B GmbH\nMontageweg 17 · Werkhalle Nord\n34117 Kassel'); expect(current.print.letterhead).not.toContain('Firma A'); expect(current.billing.supplierName).toBe('Bauunternehmen B GmbH'); expect(current.billing.paymentNote).toBeUndefined();
    await host.evaluate(element => element.dispatchEvent(new CustomEvent('company-onboarding-switch', { detail: 'a' })));
    await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('bauplan_beta_billing_profile') || '{}').supplierName)).toBe('Werkstatt A GmbH');
    await expect(dialog).toHaveCount(0);
    current = await page.evaluate(() => ({ print: JSON.parse(localStorage.getItem('bauplan_beta_print_settings') || '{}'), billing: JSON.parse(localStorage.getItem('bauplan_beta_billing_profile') || '{}') }));
    expect(current.print.logoDataUrl).toBe(logo); expect(current.print.letterhead).toBe('Eigener Briefkopf Firma A'); expect(current.print.letterheadBackground.name).toBe('Briefpapier Firma A'); expect(current.billing.paymentNote).toBe('Zahlung nur an Firma A'); expect(api.unexpected).toEqual([]);
  });

  test('company onboarding rejects a corrupt image without replacing the readable own logo', async ({ page }, testInfo) => {
    const api = await mountCompanyOnboardingProbe(page), dialog = await fillOnboardingCompany(page);
    await dialog.getByRole('button', { name: 'Weiter', exact: true }).click(); await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
    const logo = await chooseOnboardingLogo(page);
    await dialog.getByLabel('Firmenlogo (optional, PNG/JPG bis 1 MB)', { exact: true }).setInputFiles({ name: 'defekt.png', mimeType: 'image/png', buffer: Buffer.from('Kein lesbares PNG') });
    await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('kein lesbares PNG- oder JPG-Bild');
    await expect(dialog.getByAltText('Vorschau Ihres Firmenlogos', { exact: true })).toHaveAttribute('src', logo);
    expect(await page.evaluate(() => localStorage.getItem('bauplan_first_setup:onboarding-firm-a'))).toBeNull();
    await testInfo.attach('company-onboarding-invalid-logo', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });


  for (const [width, touch] of [[1280, false], [900, false], [390, false], [320, false], [390, true]] as const) {
    test.describe('letterhead integration layout ' + width + 'px touch=' + touch, () => {
      test.use({ viewport: { width, height: width === 320 ? 480 : 850 }, hasTouch: touch, isMobile: touch });
      test('keeps own paper preview and print choice readable in narrow owners', async ({ page }, testInfo) => {
        const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
        const api = await mountLetterheadIntegrationProbe(page), dialog = page.getByRole('dialog', { name: 'Briefpapier einrichten', exact: true }), host = page.locator('#letterhead-integration-probe');
        await chooseOwnLetterheadImage(page); await expect(host).toHaveAttribute('data-busy', 'false');
        await dialog.getByAltText('Vorschau des eingebetteten Briefpapiers', { exact: true }).scrollIntoViewIfNeeded();
        if (width === 320) await dialog.getByAltText('Vorschau des eingebetteten Briefpapiers', { exact: true }).evaluate(element => element.scrollIntoView({ block: 'start' }));
        await testInfo.attach('letterhead-integration-' + width + '-' + touch + '-light', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
        const original = await host.getAttribute('data-template'), checkbox = dialog.getByRole('checkbox', { name: 'Mit Briefpapier für die Vorschau', exact: true });
        await expect(checkbox).toBeChecked(); await checkbox.uncheck(); await expect(host).toHaveAttribute('data-paper', 'letterhead'); expect(await host.getAttribute('data-template')).toBe(original);
        await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.style.fontSize = '24px'; }); await page.setViewportSize({ width: 320, height: 480 });
        await checkbox.scrollIntoViewIfNeeded(); const body = dialog.locator('[data-dialog-body]'); await expect.poll(async () => body.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(100);
        expect(await body.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        for (const name of ['Schließen', 'Vorlage prüfen']) await expect(dialog.getByRole('button', { name, exact: true })).toBeVisible();
        await checkbox.check(); await expect(host).toHaveAttribute('data-paper', 'digital'); expect(await host.getAttribute('data-template')).toBe(original);
        await testInfo.attach('letterhead-integration-' + width + '-' + touch + '-dark', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(errors).toEqual([]); expect(api.unexpected).toEqual([]);
      });
    });
  }

  test('letterhead integration reads a real single-page PDF with its bundled worker', async ({ page }, testInfo) => {
    const api = await mountLetterheadIntegrationProbe(page), host = page.locator('#letterhead-integration-probe');
    await page.getByLabel('Eigenes Briefpapier laden', { exact: true }).setInputFiles(letterheadPdfFixture(1));
    await expect(page.getByAltText('Vorschau des eingebetteten Briefpapiers', { exact: true })).toBeVisible({ timeout: 15000 });
    const template = JSON.parse((await host.getAttribute('data-template'))!); expect(template.letterhead.widthMm).toBeCloseTo(297, 1); expect(template.letterhead.heightMm).toBeCloseTo(210, 1); expect(template.letterhead.dataUrl.startsWith('data:image/jpeg;base64,')).toBe(true); expect(template.letterhead.dataUrl.length).toBeLessThanOrEqual(1_400_000);
    await testInfo.attach('letterhead-integration-real-pdf', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('letterhead integration rejects corrupt and multi-page files while retaining the own sheet', async ({ page }, testInfo) => {
    const api = await mountLetterheadIntegrationProbe(page), host = page.locator('#letterhead-integration-probe'); await chooseOwnLetterheadImage(page, 'Eigenes Briefpapier.png'); const original = await host.getAttribute('data-template');
    await page.getByLabel('Eigenes Briefpapier laden', { exact: true }).setInputFiles({ name: 'defekt.png', mimeType: 'image/png', buffer: Buffer.from('Kein PNG') });
    await expect(page.getByRole('alert')).toBeFocused(); await expect(page.getByRole('alert')).toContainText('unbeschädigte PNG- oder JPG-Datei'); expect(await host.getAttribute('data-template')).toBe(original);
    await page.getByLabel('Eigenes Briefpapier laden', { exact: true }).setInputFiles(letterheadPdfFixture(2));
    await expect(page.getByRole('alert')).toBeFocused(); await expect(page.getByRole('alert')).toContainText('einseitiges'); expect(await host.getAttribute('data-template')).toBe(original);
    await testInfo.attach('letterhead-integration-invalid-file', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
  });

  test('letterhead integration ignores a real bitmap that finishes after switching companies', async ({ page }) => {
    const api = await mountLetterheadIntegrationProbe(page), host = page.locator('#letterhead-integration-probe');
    await page.evaluate(() => {
      const original = window.createImageBitmap.bind(window), target = document.getElementById('letterhead-integration-probe')!; let release!: () => void;
      const gate = new Promise<void>(resolve => { release = resolve; }); target.addEventListener('letterhead-release-image', () => release());
      window.createImageBitmap = async (...args: Parameters<typeof createImageBitmap>) => { const bitmap = await original(...args); const close = bitmap.close.bind(bitmap); Object.defineProperty(bitmap, 'close', { value: () => { close(); target.dataset.oldBitmapClosed = 'true'; } }); await gate; return bitmap; };
      target.addEventListener('letterhead-restore-decoder', () => { window.createImageBitmap = original; });
    });
    const data = await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = 210; canvas.height = 297; return canvas.toDataURL('image/png').split(',')[1]; });
    await page.getByLabel('Eigenes Briefpapier laden', { exact: true }).setInputFiles({ name: 'Firma-A.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }); await expect(host).toHaveAttribute('data-busy', 'true');
    await host.evaluate(element => element.dispatchEvent(new Event('letterhead-switch-company'))); await expect(host).toHaveAttribute('data-scope', 'company-b'); await expect(host).toHaveAttribute('data-busy', 'false');
    await host.evaluate(element => element.dispatchEvent(new Event('letterhead-release-image'))); await expect(host).toHaveAttribute('data-old-bitmap-closed', 'true'); expect(JSON.parse((await host.getAttribute('data-template'))!).letterhead).toBeUndefined(); await expect(host).toHaveAttribute('data-changes', '0');
    await host.evaluate(element => element.dispatchEvent(new Event('letterhead-restore-decoder'))); await chooseOwnLetterheadImage(page, 'Firma-B.png'); expect(JSON.parse((await host.getAttribute('data-template'))!).letterhead.name).toBe('Firma-B.png'); expect(api.unexpected).toEqual([]);
  });

  test("keeps the reduced beta navigation available", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();

    for (const route of coreRoutes) {
      await page.goto(route.path);
      await expect(
        page.getByRole("heading", { level: 1, name: route.title }),
      ).toBeVisible();
    }
  });

  test("persists a locally created project after reload", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/projects");

    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("E2E Beta Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await expect(
      page.getByText("E2E Beta Projekt", { exact: true }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Eintrag E2E Beta Projekt bearbeiten" })
      .click();
    await page
      .getByLabel("Titel für E2E Beta Projekt bearbeiten")
      .fill("E2E Beta Projekt Bearbeitet");
    await page
      .getByLabel("Beschreibung für E2E Beta Projekt bearbeiten")
      .fill("Innenausbau und Abnahmeplanung");
    await page.getByLabel("Betrag für E2E Beta Projekt bearbeiten").fill("abc");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByLabel("Betrag für E2E Beta Projekt bearbeiten"),
    ).toHaveAttribute("aria-invalid", "true");
    await expect(
      page.getByLabel("Betrag für E2E Beta Projekt bearbeiten"),
    ).toHaveAttribute("aria-describedby", /amount-error/);
    await expect(
      page.getByText("Bitte einen gültigen Betrag eingeben"),
    ).toBeVisible();
    await page
      .getByLabel("Betrag für E2E Beta Projekt bearbeiten")
      .fill("123.456,00");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText("E2E Beta Projekt Bearbeitet", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/Innenausbau und Abnahmeplanung/),
    ).toBeVisible();
    await expect(page.getByText("123.456,00 €")).toBeVisible();

    await page.reload();
    await expect(
      page.getByText("E2E Beta Projekt Bearbeitet", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/Innenausbau und Abnahmeplanung/),
    ).toBeVisible();
    await expect(page.getByText("123.456,00 €")).toBeVisible();

    await page.getByLabel("Projekte filtern").fill("Bearbeitet");
    await expect(
      page.getByText("E2E Beta Projekt Bearbeitet", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("status")).toContainText("von");
    await page.getByLabel("Projekte filtern").fill("kein treffer");
    await expect(
      page.getByText("E2E Beta Projekt Bearbeitet", { exact: true }),
    ).toBeHidden();
    await expect(
      page.getByText("Keine passenden Projekte gefunden."),
    ).toBeVisible();
    await expect(page.getByRole("status")).toHaveText(
      "0 von 2 Projekten sichtbar",
    );
    await page.getByRole("button", { name: "Filter löschen" }).click();
    await expect(page.getByLabel("Projekte filtern")).toHaveValue("");
    await expect(
      page.getByText("E2E Beta Projekt Bearbeitet", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Projekte sortieren").selectOption("title");
    await expect(page.getByLabel("Projekte sortieren")).toHaveValue("title");
    await page.getByLabel("Projekte sortieren").selectOption("status");
    await expect(page.getByLabel("Projekte sortieren")).toHaveValue("status");
    await page
      .getByLabel("Projekte nach Status filtern")
      .selectOption("Pausiert");
    await expect(
      page.getByText("E2E Beta Projekt Bearbeitet", { exact: true }),
    ).toBeHidden();
    await expect(page.getByRole("status")).toHaveText(
      "0 von 2 Projekten sichtbar",
    );
    await page.getByRole("button", { name: "Filter löschen" }).click();
    await expect(page.getByLabel("Projekte nach Status filtern")).toHaveValue(
      "",
    );
  });

  test("does not show unsaved projects when local storage is full", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/projects");

    await page.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === "bauplan_beta_store") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    });

    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("Nicht gespeichertes Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();

    await expect(
      page.getByRole("status").filter({
        hasText: "Die lokalen Daten konnten nicht gespeichert werden",
      }),
    ).toBeVisible();
    await expect(page.getByText("Nicht gespeichertes Projekt")).toBeHidden();

    await page.reload();
    await expect(page.getByText("Nicht gespeichertes Projekt")).toBeHidden();
  });

  test("blocks invalid invoice finalization and avoids phantom audit entries", async ({
    page,
  }) => {
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_beta_audit_journal");
    });
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/invoices");

    const statusSelect = page.getByLabel("Status für Abschlagsrechnung Rohbau");
    await statusSelect.selectOption("Finalisiert");
    await expect(
      page.getByRole("status").filter({
        hasText:
          "Rechnung kann nicht finalisiert werden. Fehlende Pflichtangaben:",
      }),
    ).toBeVisible();
    await expect(statusSelect).toHaveValue("Offen");

    await statusSelect.selectOption("Bezahlt");
    await expect(
      page.getByRole("status").filter({
        hasText:
          "Zahlung kann erst nach der Finalisierung der Rechnung bestätigt werden.",
      }),
    ).toBeVisible();
    await expect(statusSelect).toHaveValue("Offen");

    let invoiceAuditActions = await page.evaluate(() => {
      const entries = JSON.parse(
        localStorage.getItem("bauplan_beta_audit_journal") || "[]",
      ) as Array<{ action?: string; entityId?: string }>;
      return entries
        .filter((entry) => entry.entityId === "RE-001")
        .map((entry) => entry.action);
    });
    expect(invoiceAuditActions).not.toContain("invoice.finalized");
    expect(invoiceAuditActions).not.toContain("invoice.payment_confirmed");

    await statusSelect.selectOption("Exportiert");
    await expect(statusSelect).toHaveValue("Exportiert");
    await statusSelect.selectOption("Offen");
    await expect(statusSelect).toHaveValue("Offen");

    await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      ) as {
        invoices?: Array<Record<string, unknown>>;
      };
      store.invoices = (store.invoices || []).map((invoice) =>
        invoice.id === "RE-001"
          ? {
              ...invoice,
              supplierTaxId: "DE123456789",
              recipientAddress: "Kundenweg 4\n12345 Musterstadt",
            }
          : invoice,
      );
      localStorage.setItem("bauplan_beta_store", JSON.stringify(store));
    });
    await page.reload();

    const validInvoiceStatus = page.getByLabel(
      "Status für Abschlagsrechnung Rohbau",
    );
    await expect(validInvoiceStatus).toHaveValue("Offen");
    await page.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === "bauplan_beta_store") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    });

    await validInvoiceStatus.selectOption("Finalisiert");
    await expect(
      page.getByRole("status").filter({
        hasText:
          "Die Rechnungsdaten konnten nicht gespeichert werden. Der Audit-Eintrag wurde zurückgesetzt.",
      }),
    ).toBeVisible();
    await expect(validInvoiceStatus).toHaveValue("Offen");

    const persistedInvoiceStatus = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      ) as {
        invoices?: Array<{ id?: string; status?: string }>;
      };
      return store.invoices?.find((invoice) => invoice.id === "RE-001")?.status;
    });
    expect(persistedInvoiceStatus).toBe("Offen");

    invoiceAuditActions = await page.evaluate(() => {
      const entries = JSON.parse(
        localStorage.getItem("bauplan_beta_audit_journal") || "[]",
      ) as Array<{ action?: string; entityId?: string }>;
      return entries
        .filter((entry) => entry.entityId === "RE-001")
        .map((entry) => entry.action);
    });
    expect(invoiceAuditActions).not.toContain("invoice.finalized");

    await page.reload();
    const auditFailureStatus = page.getByLabel(
      "Status für Abschlagsrechnung Rohbau",
    );
    await expect(auditFailureStatus).toHaveValue("Offen");
    await page.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === "bauplan_beta_audit_journal") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    });

    await auditFailureStatus.selectOption("Finalisiert");
    await expect(
      page.getByRole("status").filter({
        hasText:
          "Das lokale Audit-Journal konnte nicht gespeichert werden. Die Rechnungsänderung wurde nicht übernommen.",
      }),
    ).toBeVisible();
    await expect(auditFailureStatus).toHaveValue("Offen");

    const invoiceAfterAuditFailure = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      ) as {
        invoices?: Array<{ id?: string; status?: string }>;
      };
      return store.invoices?.find((invoice) => invoice.id === "RE-001");
    });
    expect(invoiceAfterAuditFailure?.status).toBe("Offen");
    invoiceAuditActions = await page.evaluate(() => {
      const entries = JSON.parse(
        localStorage.getItem("bauplan_beta_audit_journal") || "[]",
      ) as Array<{ action?: string; entityId?: string }>;
      return entries
        .filter((entry) => entry.entityId === "RE-001")
        .map((entry) => entry.action);
    });
    expect(invoiceAuditActions).not.toContain("invoice.finalized");

    await page.reload();
    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_audit_journal",
        JSON.stringify([
          {
            id: "AUD-MANIPULIERT",
            action: "invoice.created",
            entityType: "invoice",
            entityId: "RE-001",
            entityNumber: "RE-001",
            timestamp: "2026-07-29T12:00:00.000Z",
            details: { status: "Entwurf" },
            entryHash: "fnv1a-00000000",
          },
        ]),
      );
    });
    const manipulatedJournalStatus = page.getByLabel(
      "Status für Abschlagsrechnung Rohbau",
    );
    await manipulatedJournalStatus.selectOption("Finalisiert");
    await expect(
      page.getByRole("status").filter({
        hasText:
          "Das lokale Audit-Journal ist beschädigt oder unvollständig. Die Rechnungsänderung wurde blockiert.",
      }),
    ).toBeVisible();
    await expect(manipulatedJournalStatus).toHaveValue("Offen");
    const invoiceAfterManipulatedJournal = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      ) as {
        invoices?: Array<{ id?: string; status?: string }>;
      };
      return store.invoices?.find((invoice) => invoice.id === "RE-001");
    });
    expect(invoiceAfterManipulatedJournal?.status).toBe("Offen");
  });

  test("audits invoice assignment and draft deletion in one guarded path", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/invoices");

    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Audit Entwurfsrechnung");
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Audit Entwurfsrechnung")
      .selectOption({ label: "Familie Müller" });

    const invoiceId = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      ) as { invoices?: Array<{ id: string; title: string }> };
      return store.invoices?.find(
        (invoice) => invoice.title === "E2E Audit Entwurfsrechnung",
      )?.id;
    });
    expect(invoiceId).toBeTruthy();

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Audit Entwurfsrechnung");
      await dialog.accept();
    });
    await page
      .getByRole("button", {
        name: "Eintrag E2E Audit Entwurfsrechnung löschen",
      })
      .click();
    await expect(page.getByText("E2E Audit Entwurfsrechnung")).toBeHidden();

    const actions = await page.evaluate((entityId) => {
      const journal = JSON.parse(
        localStorage.getItem("bauplan_beta_audit_journal") || "[]",
      ) as Array<{ action?: string; entityId?: string }>;
      return journal
        .filter((entry) => entry.entityId === entityId)
        .map((entry) => entry.action);
    }, invoiceId);
    expect(actions).toEqual(
      expect.arrayContaining([
        "invoice.created",
        "invoice.updated",
        "invoice.deleted",
      ]),
    );
  });

  test("resets only print layout without touching local records", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/projects");

    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("E2E Reset Schutz Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await expect(
      page.getByText("E2E Reset Schutz Projekt", { exact: true }),
    ).toBeVisible();

    await page.goto("/#/settings");
    await page
      .getByLabel("Briefkopf für Drucklayout")
      .fill("Geänderter Briefkopf\nBaustellenweg 8");
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Geänderter Briefkopf\nBaustellenweg 8",
    );

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Drucklayout wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Drucklayout zurücksetzen" })
      .click();
    await expect(
      page.getByText("Drucklayout wurde auf Standardwerte zurückgesetzt."),
    ).toBeVisible();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Bauplan Buddy\nMusterstraße 12\n12345 Musterstadt",
    );

    await page.goto("/#/projects");
    await expect(
      page.getByText("E2E Reset Schutz Projekt", { exact: true }),
    ).toBeVisible();
  });

  test("persists local records and status changes for core modules", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();

    for (const flow of entityFlows) {
      await page.goto(flow.path);

      await page.getByPlaceholder(flow.placeholder).fill(flow.title);
      await page.getByRole("button", { name: flow.addLabel }).click();
      await expect(page.getByText(flow.title, { exact: true })).toBeVisible();

      const statusSelect = page.getByLabel(`Status für ${flow.title}`);
      await statusSelect.selectOption(flow.status);
      await expect(statusSelect).toHaveValue(flow.status);
      await expect(
        page.locator("span", { hasText: flow.status }).first(),
      ).toHaveClass(/ring-/);

      await page.reload();
      await expect(page.getByText(flow.title, { exact: true })).toBeVisible();
      await expect(page.getByLabel(`Status für ${flow.title}`)).toHaveValue(
        flow.status,
      );
    }
  });

  test("persists local customer and project relationships", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();

    await page.goto("/#/customers");
    await page
      .getByPlaceholder("Kundenname eingeben")
      .fill("E2E Beziehung Kunde");
    await page.getByRole("button", { name: "Kunde anlegen" }).click();
    await expect(page.getByText("E2E Beziehung Kunde")).toBeVisible();
    await page
      .getByRole("button", { name: "Eintrag E2E Beziehung Kunde bearbeiten" })
      .click();
    await page.getByLabel("E-Mail für Kunde").fill("beziehung@example.de");
    await page.getByLabel("Telefon für Kunde").fill("+49 30 5555");
    await page
      .getByLabel("Straße und Hausnummer für Kunde")
      .fill("Beziehungsweg 7");
    await page.getByLabel("Postleitzahl für Kunde").fill("12345");
    await page.getByLabel("Ort für Kunde").fill("Musterstadt");
    await page.getByLabel("ISO-Ländercode für Kunde").fill("DE");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(page.getByText("E-Mail: beziehung@example.de")).toBeVisible();
    await expect(page.getByText("Telefon: +49 30 5555")).toBeVisible();
    await expect(page.getByText("Beziehungsweg 7")).toBeVisible();
    const structuredCustomer = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.customers.find(
        (customer: { title: string }) =>
          customer.title === "E2E Beziehung Kunde",
      );
    });
    expect(structuredCustomer).toMatchObject({
      customerAddress: "Beziehungsweg 7\n12345 Musterstadt\nDE",
      customerPostalAddress: {
        street: "Beziehungsweg 7",
        postalCode: "12345",
        city: "Musterstadt",
        countryCode: "DE",
      },
    });

    await page.goto("/#/projects");
    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("E2E Beziehung Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Beziehung Projekt")
      .selectOption({ label: "E2E Beziehung Kunde" });
    await expect(page.getByText("Kontext: E2E Beziehung Kunde")).toBeVisible();

    await page.goto("/#/quotes");
    await page
      .getByPlaceholder("Angebotstitel eingeben")
      .fill("E2E Beziehung Angebot");
    await page.getByRole("button", { name: "Angebot anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Beziehung Angebot")
      .selectOption({ label: "E2E Beziehung Kunde" });
    await page
      .getByLabel("Projekt für E2E Beziehung Angebot")
      .selectOption({ label: "E2E Beziehung Projekt" });
    await expect(
      page.getByText("Kontext: E2E Beziehung Kunde / E2E Beziehung Projekt"),
    ).toBeVisible();
    await page.getByLabel("Angebote filtern").fill("Beziehung Projekt");
    await expect(page.getByText("E2E Beziehung Angebot")).toBeVisible();
    await expect(page.getByRole("status")).toHaveText(
      "1 von 2 Angeboten sichtbar",
    );

    await page.reload();
    await expect(
      page.getByText("Kontext: E2E Beziehung Kunde / E2E Beziehung Projekt"),
    ).toBeVisible();
    await expect(
      page.getByLabel("Kunde für E2E Beziehung Angebot"),
    ).toHaveValue("KND-002");
    await expect(
      page.getByLabel("Projekt für E2E Beziehung Angebot"),
    ).toHaveValue("PRJ-002");

    await page.goto("/#/projects");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Beziehung Projekt");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Eintrag E2E Beziehung Projekt löschen" })
      .click();

    await page.goto("/#/quotes");
    await expect(
      page.getByLabel("Projekt für E2E Beziehung Angebot"),
    ).toHaveValue("");
    await expect(page.getByText("Kontext: E2E Beziehung Kunde")).toBeVisible();

    await page.goto("/#/customers");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Beziehung Kunde");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Eintrag E2E Beziehung Kunde löschen" })
      .click();

    await page.goto("/#/quotes");
    await expect(
      page.getByLabel("Kunde für E2E Beziehung Angebot"),
    ).toHaveValue("");
    await expect(page.getByText("Kontext: E2E Beziehung")).toHaveCount(0);
  });

  test("inspects a company ZIP before creating a learning review", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Kalkulation", "Projekt"],
        ["Material", "Personal", "Auftragswert"],
        ["Einheitspreis", 125.5],
        ["Positionssumme", 1568.75],
        ["Auftragswert", "103.733,00 EUR"],
      ]),
      "Vorkalkulation",
    );
    const gaeb = `<?xml version="1.0" encoding="UTF-8"?>
      <GAEB><Prj><PrjNo>BI2290</PrjNo><PrjName>Projekt</PrjName><BoQ>
      <BoQNo>01</BoQNo><BoQName>Stahlbau</BoQName><BoQCtgy><RNoPart>01</RNoPart>
      <LblTx>Metallbau</LblTx><Item><RNoPart>0010</RNoPart><Qty>12.5</Qty><QU>m</QU>
      <Description><CompleteText>Geländer liefern und montieren</CompleteText></Description>
      </Item></BoQCtgy></BoQ></Prj></GAEB>`;
    const zipped = zipSync({
      "Kunde/Projekt/Ausschreibung bzw. Anfrage/LV.x83": Buffer.from(gaeb),
      "Kunde/Projekt/Kalkulationen/Position.xlsx": Buffer.from(
        XLSX.write(workbook, { type: "array", bookType: "xlsx" }),
      ),
      "Kunde/Projekt/Pläne Auftraggeber/Plan.pdf": Buffer.from("Plan"),
    });
    await page
      .getByLabel("Firmenarchiv als ZIP-Datei auswählen")
      .setInputFiles({
        name: "Firmenprojekt.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(zipped),
      });

    await expect(
      page.getByText(/3 Dateien lokal geprüft\. 1 Projekt/),
    ).toBeVisible();
    await expect(
      page.getByText("Kunde\\Projekt", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Lernprüfung vormerken" }).click();
    await expect(
      page.getByRole("button", { name: "Vorgemerkt" }),
    ).toBeVisible();
    await expect(page.getByText(/1 offene Lernprüfung/)).toBeVisible();

    const reviews = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("bauplan_buddy_company_archive_reviews_v2") ??
          "[]",
      ),
    );
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({
      schemaVersion: 2,
      status: "source_review",
      projectPath: "Kunde\\Projekt",
      safeguards: {
        sourceFilesRemainLocal: true,
        pricesAppliedAutomatically: false,
      },
    });

    await page.reload();
    await expect(page.getByText(/1 offene Lernprüfung/)).toBeVisible();
    await page.getByText("Kunde\\Projekt", { exact: true }).click();
    await expect(
      page.getByText("Quellenprüfung", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Positionszuordnung", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Kaufmännische Freigabe", { exact: true }),
    ).toBeVisible();
    const archiveChooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Quellen analysieren" }).click();
    await (
      await archiveChooser
    ).setFiles({
      name: "Firmenprojekt.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(zipped),
    });
    await expect(
      page.getByText(/2 Quellen analysiert und 1 Positionsvorschlag/),
    ).toBeVisible();
    await expect(
      page.getByText("Geländer liefern und montieren").first(),
    ).toBeVisible();
    await expect(
      page.getByText("Positionsprüfung · 1 offen", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Bestätigen" }).click();
    await expect(
      page.getByText("Positionsprüfung · 0 offen", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Quellenprüfung abschließen" })
      .click();
    await expect(
      page.getByText("Abgeschlossen", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText(/0 von 1 bestätigten LV-Positionen zugeordnet/),
    ).toBeVisible();
    await page
      .getByLabel("Kalkulationsquelle für LV-Position 0.01.0010")
      .selectOption({ label: "Position · Vorkalkulation" });
    await expect(
      page.getByText(/1 von 1 bestätigten LV-Positionen zugeordnet/),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Positionszuordnung abschließen" })
      .click();
    await expect(
      page.getByText(/0 bestätigt · 3 offen · 3 Prüfwerte/),
    ).toBeVisible();
    await expect(
      page.getByText(
        /Rechnerisch plausibel: Menge × Einheitspreis = 1\.568,75/,
      ),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      page.getByRole("button", { name: /Einheitspreis 125,50.*bestätigen/ }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page
      .getByRole("button", { name: /Einheitspreis 125,50.*bestätigen/ })
      .click();
    await page
      .getByRole("button", { name: /Positionssumme 1\.568,75.*bestätigen/ })
      .click();
    await page
      .getByRole("button", {
        name: /Projekt-\/Vertragssumme 103\.733,00.*verwerfen/,
      })
      .click();
    await expect(
      page.getByText(/2 bestätigt · 0 offen · 3 Prüfwerte/),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Kaufmännische Prüfung abschließen" })
      .click();

    const analyzedReview = await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem("bauplan_buddy_company_archive_reviews_v2") ??
            "[]",
        )[0],
    );
    expect(analyzedReview).toMatchObject({
      status: "approved",
      gates: {
        sourceReviewComplete: true,
        positionMappingComplete: true,
        commercialApprovalComplete: true,
      },
      safeguards: { pricesAppliedAutomatically: false },
      analysis: {
        positionProposals: [expect.objectContaining({ decision: "confirmed" })],
        calculationCandidates: [
          expect.objectContaining({ label: "Position · Vorkalkulation" }),
        ],
        positionMappings: [
          expect.objectContaining({
            calculationCandidateId: expect.stringMatching(/^calculation-/),
          }),
        ],
        commercialEvidence: expect.arrayContaining([
          expect.objectContaining({
            valueType: "unit_price",
            amount: 125.5,
            decision: "confirmed",
          }),
          expect.objectContaining({
            valueType: "position_total",
            amount: 1568.75,
            decision: "confirmed",
          }),
          expect.objectContaining({
            valueType: "project_total",
            amount: 103733,
            decision: "rejected",
          }),
        ]),
        approvedExperiences: [
          expect.objectContaining({ unitPrice: 125.5, unit: "m" }),
        ],
      },
    });
    const learnedExperience = await page.evaluate(() => {
      const workspace = JSON.parse(
        localStorage.getItem("bauplan_beta_store") ?? "{}",
      );
      return workspace.tenderExperiences?.find((record: { id?: string }) =>
        record.id?.startsWith("archive-experience-"),
      );
    });
    expect(learnedExperience).toMatchObject({
      origin: "company-archive",
      sourceProjectId: expect.stringMatching(/^archive-review-/),
      sourceProjectName: "Kunde\\Projekt",
      lineItem: {
        ordinal: "0.01.0010",
        title: "Geländer liefern und montieren",
        unit: "m",
      },
      recipe: { explicitUnitPrice: 125.5 },
    });
    await page.getByLabel("LV-Text für Angebot einfügen").fill(`
Projekt : Folgeprojekt Nord
LV : Geländerprüfung
0.01.0010 . Geländer liefern und montieren
................ 10,000 m
    `);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();
    await expect(
      page.getByText(/Geprüfter Firmenarchivwert aus Kunde\\Projekt/),
    ).toBeVisible();
    await expect(page.getByText(/Richtwert 125,50/)).toBeVisible();
    await page.getByRole("button", { name: "Vorschlag übernehmen" }).click();
    await page.getByRole("button", { name: "Änderungen prüfen" }).click();
    await page.getByRole("button", { name: "Angebotsentwurf anlegen" }).click();
    await page.getByText(/Interne Kalkulation · 1 Position/).click();
    await expect(
      page.getByText(/Deckungsbeitrag nicht belastbar/),
    ).toBeVisible();
    await expect(
      page.getByText(/Kalkulationsherkunft für 1 übernommenen/),
    ).toBeVisible();
    const suggestionAdoptions = await page.evaluate(() => {
      const workspace = JSON.parse(
        localStorage.getItem("bauplan_beta_store") ?? "{}",
      );
      return workspace.quotes?.[0]?.tenderSuggestionAdoptions;
    });
    expect(suggestionAdoptions).toEqual([
      expect.objectContaining({
        lineItemOrdinal: "0.01.0010",
        origin: "company-archive",
        sourceRecordId: expect.stringMatching(/^archive-experience-/),
        sourceProjectName: "Kunde\\Projekt",
        suggestedUnitPrice: 125.5,
      }),
    ]);
    await page.reload();
    await expect(
      page.getByText(/Kalkulationsherkunft für 1 übernommenen/),
    ).toBeVisible();
    await page.getByText("Kunde\\Projekt", { exact: true }).click();
    await expect(
      page.getByText("Geländer liefern und montieren").first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Quellenprüfung abgeschlossen" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Positionszuordnung abgeschlossen" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Kaufmännische Prüfung abgeschlossen" }),
    ).toBeDisabled();
    await page.goto("/#/settings");
    const archiveBackupDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Daten sichern" }).click();
    const archiveBackup = await archiveBackupDownload;
    const archiveBackupPath = await archiveBackup.path();
    expect(archiveBackupPath).toBeTruthy();
    const archiveBackupJson = JSON.parse(
      await readFile(archiveBackupPath!, "utf8"),
    );
    expect(archiveBackupJson).toMatchObject({
      schemaVersion: 13,
      store: {
        quotes: expect.arrayContaining([
          expect.objectContaining({
            tenderCalculationSnapshot: expect.objectContaining({
              salesTotal: 1255,
              contributionMargin: null,
              costBasisComplete: false,
            }),
            tenderSuggestionAdoptions: [
              expect.objectContaining({
                origin: "company-archive",
                suggestedUnitPrice: 125.5,
              }),
            ],
          }),
        ]),
      },
      companyArchiveReviews: [
        expect.objectContaining({
          status: "approved",
          projectPath: "Kunde\\Projekt",
        }),
      ],
    });
    await page.goto("/#/quotes");
    await page.getByText("Kunde\\Projekt", { exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      page.getByText("Quellenprüfung", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", { name: "Lernprüfung Kunde\\Projekt löschen" })
      .click();
    await expect(page.getByText(/offene Lernprüfung/)).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const workspace = JSON.parse(
            localStorage.getItem("bauplan_beta_store") ?? "{}",
          );
          return (workspace.tenderExperiences ?? []).filter(
            (record: { id?: string }) =>
              record.id?.startsWith("archive-experience-"),
          ).length;
        }),
      )
      .toBe(0);
    expect(
      await page.evaluate(() => {
        const workspace = JSON.parse(
          localStorage.getItem("bauplan_beta_store") ?? "{}",
        );
        return workspace.quotes?.[0]?.tenderSuggestionAdoptions?.length;
      }),
    ).toBe(1);

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/#/settings");
    page.once("dialog", (dialog) => dialog.accept());
    const archiveBackupReload = page.waitForEvent("load");
    await page
      .getByLabel("Datensicherung auswählen")
      .setInputFiles(archiveBackupPath!);
    await archiveBackupReload;
    await page.goto("/#/quotes");
    await expect(page.getByText(/1 offene Lernprüfung/)).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const workspace = JSON.parse(
            localStorage.getItem("bauplan_beta_store") ?? "{}",
          );
          return (workspace.tenderExperiences ?? []).filter(
            (record: { id?: string }) =>
              record.id?.startsWith("archive-experience-"),
          ).length;
        }),
      )
      .toBe(1);

    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", { name: "Lernprüfung Kunde\\Projekt löschen" })
      .click();
    await expect(page.getByText(/offene Lernprüfung/)).toHaveCount(0);
  });

  test("imports GAEB DA XML into the reviewed LV flow", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");

    const gaebXml = `<?xml version="1.0" encoding="UTF-8"?>
<GAEB xmlns="http://www.gaeb.de/GAEB_DA_XML/DA83/3.3">
  <PrjInfo><PrjNo>10756</PrjNo><PrjName>Laar Logistikzentrum</PrjName></PrjInfo>
  <Award><BoQ><BoQInfo><BoQNo>460060</BoQNo><Name>Stahlbauarbeiten</Name></BoQInfo>
    <BoQBody><BoQCtgy><RNoPart>1</RNoPart><LblTx><span>Stahlbau</span></LblTx>
      <BoQBody><BoQCtgy><RNoPart>1</RNoPart><LblTx><span>Überladeplatz</span></LblTx>
        <Itemlist><Item ID="ID_10"><RNoPart>10</RNoPart><Qty>3.000</Qty><QU>to</QU>
          <Description><CompleteText><span>Stahlbau Überladeplatz</span></CompleteText></Description>
          <UP>2199.12</UP><IT>6597.36</IT>
        </Item></Itemlist>
      </BoQCtgy></BoQBody>
    </BoQCtgy></BoQBody>
  </BoQ></Award>
</GAEB>`;
    await page.locator('input[aria-label="LV-Datei auswählen"]').setInputFiles({
      name: "stahlbau.x83",
      mimeType: "application/xml",
      buffer: Buffer.from(gaebXml, "utf8"),
    });

    await expect(
      page.getByText(
        "GAEB-LV wurde gelesen: 1 Position. Bitte Positionen prüfen.",
      ),
    ).toBeVisible();
    await expect(page.getByLabel("LV-Text für Angebot einfügen")).toHaveValue(
      /1\.1\.10.*Stahlbau Überladeplatz/,
    );
    await page.getByRole("button", { name: /LV pr.fen/ }).click();
    await expect(
      page.getByLabel("Bezeichnung für LV-Position 1.1.10"),
    ).toHaveValue("Stahlbau Überladeplatz");
    await expect(
      page.getByLabel("Menge für LV-Position 1.1.10", { exact: true }),
    ).toHaveValue("3");
    await expect(page.getByText(/LV-EP\s*2\.199/)).toBeVisible();
  });

  test("imports an Excel LV into the reviewed LV flow", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ["OZ", "Kurztext", "Langtext", "Menge", "ME", "EP", "GB", "Positionsart"],
      [
        "1.1.10",
        "Stahlbau Überladeplatz",
        "Ausführung verzinkt",
        3,
        "to",
        2199.12,
        6597.36,
        "Normal",
      ],
      ["1.1.20", "Steckgeländer", "", 1, "St", 450, "", "Bedarf"],
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, "LV");
    const xlsxBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });
    await page.locator('input[aria-label="LV-Datei auswählen"]').setInputFiles({
      name: "stahlbau.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(xlsxBuffer),
    });

    await expect(
      page.getByText(
        "Tabellen-LV wurde gelesen: 2 Positionen aus LV. Bitte Positionen prüfen.",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: /LV pr.fen/ }).click();
    await expect(
      page.getByLabel("Menge für LV-Position 1.1.10", { exact: true }),
    ).toHaveValue("3");
    await expect(page.getByText(/LV-EP\s*2\.199/)).toBeVisible();
    await expect(
      page.getByLabel("Positionsart für LV-Position 1.1.20"),
    ).toHaveValue("optional");
    await expect(page.getByText("2 von 2 sichtbar")).toBeVisible();
    await page
      .getByLabel("Arbeitsstatus der LV-Positionen filtern")
      .selectOption("optional");
    await expect(page.getByText("1 von 2 sichtbar")).toBeVisible();
    await expect(
      page.getByLabel("Menge für LV-Position 1.1.10", { exact: true }),
    ).toBeHidden();
    await expect(page.getByLabel("Menge für LV-Position 1.1.20")).toBeVisible();
    await page
      .getByLabel("Geprüfte LV-Positionen durchsuchen")
      .fill("unbekannt");
    await expect(page.getByText("0 von 2 sichtbar")).toBeVisible();
    await expect(
      page.getByText("Keine LV-Position passt zu Suche und Arbeitsstatus."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Filter zurücksetzen" }).click();
    await expect(page.getByText("2 von 2 sichtbar")).toBeVisible();
  });

  test("returns a checked Excel calculation into one persisted quote", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      ["Bauplan Buddy Excel-Übergabe"],
      ["Vorlage", "Geländer"],
    ]);
    XLSX.utils.sheet_add_aoa(worksheet, [[8000]], { origin: "F5" });
    XLSX.utils.sheet_add_aoa(worksheet, [[12500]], { origin: "F6" });
    XLSX.utils.sheet_add_aoa(worksheet, [[1000]], { origin: "F7" });
    XLSX.utils.sheet_add_aoa(worksheet, [[12500]], { origin: "F8" });
    XLSX.utils.book_append_sheet(workbook, worksheet, "Kalkulation");
    const xlsxBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });

    await page.getByLabel("Berechnete Excel-Datei einlesen").setInputFiles({
      name: "gelaender-kalkuliert.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(xlsxBuffer),
    });

    await expect(
      page.getByText("Excel-Rückgabewerte wurden eingelesen."),
    ).toBeVisible();
    const transferButton = page.getByRole("button", {
      name: "Als Angebotsentwurf übernehmen",
    });
    await expect(transferButton).toBeEnabled();
    await transferButton.click();

    await expect(
      page.getByRole("button", { name: "Als Angebotsentwurf übernommen" }),
    ).toBeDisabled();
    await expect(
      page.getByText("Angebot Geländer", { exact: true }),
    ).toHaveCount(1);
    await expect(page.getByText("12.500,00 €", { exact: true })).toBeVisible();

    await page.reload();
    await expect(
      page.getByText("Angebot Geländer", { exact: true }),
    ).toHaveCount(1);
    await expect(page.getByText("12.500,00 €", { exact: true })).toBeVisible();
  });

  test("persists company calculation defaults in the Excel handoff", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/settings");

    await page.getByLabel("Lohnsatz in EUR pro Stunde").fill("68.5");
    await page.getByLabel("Gemeinkosten in Prozent").fill("12");
    await page.getByLabel("Risiko in Prozent").fill("4");
    await page.getByLabel("Marge in Prozent").fill("9");
    await page.reload();

    await expect(page.getByLabel("Lohnsatz in EUR pro Stunde")).toHaveValue(
      "68.5",
    );
    await expect(page.getByLabel("Gemeinkosten in Prozent")).toHaveValue("12");
    await expect(page.getByLabel("Risiko in Prozent")).toHaveValue("4");
    await expect(page.getByLabel("Marge in Prozent")).toHaveValue("9");

    await page.goto("/#/quotes");
    await expect(
      page.getByText(
        "Gespeicherte Firmenwerte werden als prüfbare Vorschläge eingetragen.",
        { exact: false },
      ),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Excel-Übergabe herunterladen" })
      .click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      stream.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      stream.on("end", resolve);
      stream.on("error", reject);
    });
    const workbook = XLSX.read(Buffer.concat(chunks), { type: "buffer" });
    const calculation = workbook.Sheets.Kalkulation;

    expect(calculation.I6?.v).toBe(68.5);
    expect(calculation.I9?.v).toBe(12);
    expect(calculation.I10?.v).toBe(4);
    expect(calculation.I11?.v).toBe(9);
    expect(calculation.F7?.f).toBe("ROUND(I16,2)");
    expect(calculation.F8?.f).toBe("ROUND(F7*B5,2)");
  });

  test("imports a Goldbeck table profile and rejects a profile mismatch", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");
    await page
      .getByLabel("Tabellenprofil für LV-Import")
      .selectOption("goldbeck");

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      [
        "OZ-Nummer",
        "Kurzbeschreibung",
        "Langbeschreibung",
        "Ausschreibungsmenge",
        "ME",
        "Angebots-EP",
        "Angebots-GB",
        "Pos.-Art",
      ],
      [
        "3.2.10",
        "Rammschutz Stahl",
        "Liefern und montieren",
        8,
        "St",
        350,
        2800,
        "Normal",
      ],
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Goldbeck-LV");
    const xlsxBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });
    const input = page.locator('input[aria-label="LV-Datei auswählen"]');
    await input.setInputFiles({
      name: "goldbeck-stahlbau.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(xlsxBuffer),
    });
    await expect(
      page.getByText(
        "Tabellen-LV wurde gelesen: 1 Position aus Goldbeck-LV mit Profil Goldbeck-Tabellen-LV. Bitte Positionen prüfen.",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "LV prüfen" }).click();
    await expect(page.getByLabel("Menge für LV-Position 3.2.10")).toHaveValue(
      "8",
    );
    await expect(page.getByText(/LV-EP\s*350/)).toBeVisible();

    await page.getByLabel("Tabellenprofil für LV-Import").selectOption("mbn");
    await input.setInputFiles({
      name: "goldbeck-stahlbau.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(xlsxBuffer),
    });
    await expect(
      page.getByText(
        "Keine passende LV-Kopfzeile für das Profil MBN-Tabellen-LV gefunden. Erforderlich sind OZ sowie Kurztext oder Menge.",
      ),
    ).toBeVisible();
    await expect(page.getByLabel("LV-Text für Angebot einfügen")).toHaveValue(
      "",
    );
    await expect(
      page.getByRole("button", { name: "LV prüfen" }),
    ).toBeDisabled();
  });

  test("creates and reuses a custom Excel column profile", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");
    await page.getByRole("button", { name: "Profil anlegen" }).click();
    await page.getByLabel("Name des Tabellenprofils").fill("GU Nord 2026");
    await page.getByLabel("Auftraggeber des Tabellenprofils").fill("GU Nord");
    await page
      .getByLabel("OZ / Positionsnummer im Tabellenprofil")
      .fill("Positions-Code");
    await page
      .getByLabel("Kurztext im Tabellenprofil")
      .fill("Leistung kompakt");
    await page
      .getByLabel("Langtext im Tabellenprofil")
      .fill("Technischer Text");
    await page.getByLabel("Menge im Tabellenprofil").fill("Vordersatz");
    await page
      .getByLabel("Einheit im Tabellenprofil")
      .fill("Abrechnungseinheit");
    await page.getByLabel("Einheitspreis im Tabellenprofil").fill("Bieter-EP");
    await page
      .getByRole("button", { name: "Tabellenprofil speichern" })
      .click();
    await expect(
      page.getByText("Tabellenprofil wurde lokal gespeichert."),
    ).toBeVisible();
    await expect(
      page.getByRole("paragraph").filter({ hasText: "GU Nord 2026" }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Tabellenprofil GU Nord 2026 bearbeiten" })
      .click();
    await page.getByLabel("Name des Tabellenprofils").fill("GU Nord Standard");
    await page.getByLabel("Name des Tabellenprofils").press("Enter");
    await expect(
      page.getByText("Tabellenprofil wurde aktualisiert."),
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole("paragraph").filter({ hasText: "GU Nord Standard" }),
    ).toBeVisible();
    await page
      .getByLabel("Tabellenprofil für LV-Import")
      .selectOption({ label: "GU Nord Standard" });

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      [
        "Positions-Code",
        "Leistung kompakt",
        "Technischer Text",
        "Vordersatz",
        "Abrechnungseinheit",
        "Bieter-EP",
      ],
      ["7.1.10", "Stahltür", "T30, verzinkt", 4, "St", 950],
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, "GU-LV");
    const xlsxBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });
    await page.locator('input[aria-label="LV-Datei auswählen"]').setInputFiles({
      name: "gu-nord.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(xlsxBuffer),
    });
    await expect(
      page.getByText(
        "Tabellen-LV wurde gelesen: 1 Position aus GU-LV mit Profil GU Nord Standard. Bitte Positionen prüfen.",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "LV prüfen" }).click();
    await expect(page.getByLabel("Menge für LV-Position 7.1.10")).toHaveValue(
      "4",
    );
    await expect(page.getByText(/LV-EP\s*950/)).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", { name: "Tabellenprofil GU Nord Standard löschen" })
      .click();
    await expect(
      page.getByText("Tabellenprofil wurde gelöscht."),
    ).toBeVisible();
    await expect(page.getByLabel("Tabellenprofil für LV-Import")).toHaveValue(
      "auto",
    );
    await expect(
      page.getByText("Noch keine eigenen Tabellenprofile gespeichert."),
    ).toBeVisible();
  });

  test("exports a reviewed LV as structured JSON and CSV", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");
    await page.getByPlaceholder(/LV-Text/).fill(`
Projekt : 10756 Laar - Logistikzentrum
LV : 460060 Stahlbauarbeiten
1 . Stahlbau
1.1 . Geländer
1.1.10 . Geländer liefern und montieren
12,000 m ......................... 180,00 2.160,00
`);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();
    await page.getByRole("button", { name: "LV-EP übernehmen" }).click();
    await page.getByRole("button", { name: "Änderungen prüfen" }).click();

    const jsonDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "LV-Prüfung als JSON" }).click();
    const jsonDownload = await jsonDownloadPromise;
    expect(jsonDownload.suggestedFilename()).toMatch(
      /^bauplan-buddy-lv-pruefung-460060-\d{4}-\d{2}-\d{2}\.json$/,
    );
    const jsonPath = await jsonDownload.path();
    expect(jsonPath).toBeTruthy();
    const payload = JSON.parse(await readFile(jsonPath!, "utf8"));
    expect(payload).toMatchObject({
      type: "tender-review",
      schemaVersion: 1,
      tender: { lvNumber: "460060", projectNumber: "10756" },
      summary: { itemCount: 1, netTotal: 2160 },
      items: [
        expect.objectContaining({
          ordinal: "1.1.10",
          sourceUnitPrice: 180,
          calculation: expect.objectContaining({
            unitPrice: 180,
            totalPrice: 2160,
          }),
        }),
      ],
    });

    const csvDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "LV-Prüfung als CSV" }).click();
    const csvDownload = await csvDownloadPromise;
    expect(csvDownload.suggestedFilename()).toMatch(
      /^bauplan-buddy-lv-pruefung-460060-\d{4}-\d{2}-\d{2}\.csv$/,
    );
    const csvPath = await csvDownload.path();
    expect(csvPath).toBeTruthy();
    const csv = await readFile(csvPath!, "utf8");
    expect(csv).toContain('"OZ";"Kurztext"');
    expect(csv).toContain('"1.1.10";"Geländer liefern und montieren"');
    expect(csv).toContain('"180,00";"2160,00"');
  });

  test("saves and reuses one local calculation template", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");
    await page.getByPlaceholder(/LV-Text/).fill(`
Projekt : 20001 Logistikhalle Nord
LV : 500100 Stahlbau
1 . Stahlbau
1.1 . Geländer
1.1.10 . Industriegeländer Stahlbühne
Geländer liefern und montieren, feuerverzinkt
20,000 m .........................
`);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();
    await page.getByLabel("Materialkosten für LV-Position 1.1.10").fill("80");
    await page.getByLabel("Lohnstunden für LV-Position 1.1.10").fill("1");
    await page.getByLabel("Lohnsatz für LV-Position 1.1.10").fill("60");
    await expect(
      page.getByRole("button", { name: "Kalkulation als Vorlage speichern" }),
    ).toBeDisabled();
    await page.getByRole("button", { name: "Änderungen prüfen" }).click();
    await page
      .getByRole("button", { name: "Kalkulation als Vorlage speichern" })
      .click();
    await expect(
      page.getByText("Kalkulationsvorlage wurde lokal gespeichert."),
    ).toBeVisible();

    await page.getByLabel("Materialkosten für LV-Position 1.1.10").fill("90");
    await page.getByRole("button", { name: "Änderungen prüfen" }).click();
    await page
      .getByRole("button", { name: "Kalkulation als Vorlage speichern" })
      .click();
    const templates = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return (store.tenderExperiences ?? []).filter(
        (record: { kind?: string }) => record.kind === "template",
      );
    });
    expect(templates).toHaveLength(1);
    expect(templates[0]).toMatchObject({
      kind: "template",
      templateName: "Industriegeländer Stahlbühne",
      recipe: { materialCost: 90, laborHours: 1, laborRate: 60 },
    });

    await page.reload();
    await page.getByPlaceholder(/LV-Text/).fill(`
Projekt : 20002 Logistikhalle Süd
LV : 500101 Stahlbau
1 . Stahlbau
1.1 . Geländer
1.1.20 . Industriegeländer Stahlbühne
Geländer liefern und montieren, feuerverzinkt
10,000 m .........................
1.1.30 . Industriegeländer Podest
Geländer liefern und montieren, feuerverzinkt
5,000 m .........................
1.1.40 . Bedarfsposition Rammschutz
1,000 St .........................
`);
    await page.getByRole("button", { name: /LV prüfen/ }).click();
    await expect(
      page
        .getByText(/Vorschlag aus Vorlage Industriegeländer Stahlbühne/)
        .first(),
    ).toBeVisible();
    await expect(
      page.getByText(/Preisstand aktuell \(0 Tage\)/).first(),
    ).toBeVisible();
    await expect(
      page.getByText(/Richtwert 150,00.*1 Preisquelle/).first(),
    ).toBeVisible();
    await expect(
      page
        .getByText(
          "Noch keine belastbare Preisbandbreite aus mindestens drei Quellen.",
        )
        .first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sichtbare auswählen" }).click();
    await expect(page.getByText("3 ausgewählt")).toBeVisible();
    await page
      .getByLabel("Kalkulationsvorlage für ausgewählte LV-Positionen")
      .selectOption({ label: "Industriegeländer Stahlbühne (m)" });
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("button", { name: "Vorlage anwenden" }).click();
    await expect(
      page.getByLabel("Materialkosten für LV-Position 1.1.20"),
    ).toHaveValue("");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Vorlage anwenden" }).click();
    await expect(page.getByText("0 ausgewählt")).toBeVisible();
    await expect(page.getByText(/auf 2 Positionen angewendet/)).toBeVisible();
    await expect(
      page.getByText(/1 inkompatible Position wurde übersprungen/),
    ).toBeVisible();
    await expect(
      page.getByLabel("Materialkosten für LV-Position 1.1.20"),
    ).toHaveValue("90");
    await expect(
      page.getByLabel("Materialkosten für LV-Position 1.1.30"),
    ).toHaveValue("90");
    await expect(
      page.getByLabel("Materialkosten für LV-Position 1.1.40"),
    ).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "Angebotsentwurf anlegen" }),
    ).toBeDisabled();
    await page.getByRole("button", { name: "Änderungen prüfen" }).click();
    await expect(page.getByText(/2\.250,00\s*€/).first()).toBeVisible();

    await expect(
      page.getByRole("heading", { name: "Kalkulationsvorlagen" }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "Vorlage Industriegeländer Stahlbühne bearbeiten",
      })
      .click();
    await page.getByLabel("Vorlagenname").fill("Industriegeländer Premium");
    await page.getByLabel("Gewerk der Kalkulationsvorlage").fill("Stahlbau");
    await page.getByLabel("Materialkosten der Kalkulationsvorlage").fill("100");
    await page.getByLabel("Vorlagenname").press("Enter");
    await expect(
      page.getByText("Kalkulationsvorlage wurde aktualisiert."),
    ).toBeVisible();
    await expect(
      page.getByText("Industriegeländer Premium", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/Material 100 €/)).toBeVisible();

    await page.reload();
    await expect(
      page.getByText("Industriegeländer Premium", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Kalkulationsvorlagen durchsuchen").fill("Stahlbau");
    await expect(
      page.getByText("Industriegeländer Premium", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Kalkulationsvorlagen durchsuchen").fill("Maler");
    await expect(
      page.getByText("Keine passende Kalkulationsvorlage gefunden."),
    ).toBeVisible();
    await page.getByLabel("Kalkulationsvorlagen durchsuchen").fill("");
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", {
        name: "Vorlage Industriegeländer Premium löschen",
      })
      .click();
    await expect(
      page.getByText("Kalkulationsvorlage wurde gelöscht."),
    ).toBeVisible();
    await expect(
      page.getByText("Noch keine Kalkulationsvorlagen gespeichert."),
    ).toBeVisible();
  });

  test("reviews PDF LV positions and creates a local quote draft", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");

    await expect(
      page.getByRole("heading", { name: "Angebot aus LV vorbereiten" }),
    ).toBeVisible();
    const lvPdf = new jsPDF();
    lvPdf.text(
      [
        "Projekt : 10756 Laar - Logistikzentrum Borghese",
        "LV : 460060 Stahlbauarbeiten - konstruktiv",
        "1 . Stahlbau",
        "1.1 . Ueberladeplatz",
        "1.1.10 . Stahlbau Ueberladeplatz",
        "Ausfuehrung verzinkt",
        "................ 3,000 to 2.199,12 6.597,36",
        "1.1.20 . Bedarfsposition Steckgelaender",
        "Nur Einh .- Pr .",
        "................ 1,000 St",
      ],
      10,
      10,
    );
    await page.locator('input[aria-label="LV-Datei auswählen"]').setInputFiles({
      name: "lv-stahlbau.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(lvPdf.output("arraybuffer")),
    });
    await expect(page.getByText(/PDF-LV wurde gelesen/)).toBeVisible();
    await expect(page.getByLabel("LV-Text für Angebot einfügen")).toHaveValue(
      /Stahlbau Ueberladeplatz/,
    );
    await page.getByRole("button", { name: /LV pr.fen/ }).click();

    await expect(
      page.getByText("Stahlbauarbeiten - konstruktiv").first(),
    ).toBeVisible();
    await expect(
      page.getByText("Laar - Logistikzentrum Borghese", { exact: true }).last(),
    ).toBeVisible();
    await expect(page.getByRole("cell", { name: "1.1.10" })).toBeVisible();
    await expect(
      page.getByLabel("Positionsart für LV-Position 1.1.20"),
    ).toHaveValue("optional");
    await expect(page.getByText("Prüfhinweise")).toBeVisible();
    await expect(
      page.getByText("1.1.10: Kalkulationsansatz fehlt."),
    ).toBeVisible();

    await expect(page.getByText(/LV-EP\s*2\.199/)).toBeVisible();
    await page.getByRole("button", { name: "LV-EP übernehmen" }).click();
    await expect(page.getByLabel(/Einheitspreis direkt.*1\.1\.10/)).toHaveValue(
      "2199.12",
    );
    await page
      .getByLabel("Menge für LV-Position 1.1.10", { exact: true })
      .fill("4");
    const pdfReviewPlanRow = page
      .getByRole("row")
      .filter({ hasText: "1.1.10" });
    await pdfReviewPlanRow.locator("summary").first().click();
    await page.getByLabel(/Planname.*1\.1\.10/).fill("Tragwerksplan Halle");
    await page.getByLabel(/Plannummer.*1\.1\.10/).fill("S-101");
    await page.getByLabel(/Planrevision.*1\.1\.10/).fill("C");
    await page.getByLabel(/Planseite.*1\.1\.10/).fill("2");
    await page.getByLabel(/Ermittelter Planwert.*1\.1\.10/).fill("3,5");
    await expect(
      page.getByText(
        "Revision erfassen und Planmenge ausdrücklich bestätigen.",
      ),
    ).toBeVisible();
    await pdfReviewPlanRow.getByRole("checkbox").last().check();
    await expect(
      page.getByText(/Abweichung: -0,5 to \(-12,5 %\)/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Angebotsentwurf anlegen" }),
    ).toBeDisabled();
    await page.getByRole("button", { name: "Änderungen prüfen" }).click();
    await expect(page.getByText(/8\.796,48\s*€/).first()).toBeVisible();
    await expect(
      page.getByText("1.1.20: Kalkulationsansatz fehlt."),
    ).toBeVisible();
    await page
      .getByLabel("Arbeitsstatus der LV-Positionen filtern")
      .selectOption("calculated");
    await expect(page.getByText("1 von 2 sichtbar")).toBeVisible();
    await expect(
      page.getByLabel("Menge für LV-Position 1.1.10", { exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Menge für LV-Position 1.1.20")).toBeHidden();
    await page
      .getByLabel("Arbeitsstatus der LV-Positionen filtern")
      .selectOption("open");
    await expect(
      page.getByLabel("Menge für LV-Position 1.1.10", { exact: true }),
    ).toBeHidden();
    await expect(page.getByLabel("Menge für LV-Position 1.1.20")).toBeVisible();
    await page.getByRole("button", { name: "Filter zurücksetzen" }).click();

    await page.getByRole("button", { name: "Angebotsentwurf anlegen" }).click();

    await expect(
      page.getByText(
        "Angebotsentwurf aus LV angelegt. Bitte Positionen und Kalkulationsansätze prüfen.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText("Angebot Stahlbauarbeiten - konstruktiv"),
    ).toBeVisible();
    const createdQuote = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.quotes?.find(
        (quote: { title?: string }) =>
          quote.title === "Angebot Stahlbauarbeiten - konstruktiv",
      );
    });
    expect(createdQuote).toMatchObject({
      amount: 8796.48,
      lineItems: [
        expect.objectContaining({
          description: "1.1.10 Stahlbau Ueberladeplatz",
          quantity: 4,
          unitPrice: 2199.12,
          unit: "to",
        }),
      ],
    });
    const createdExperience = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.tenderExperiences?.find(
        (record: { lineItem?: { ordinal?: string } }) =>
          record.lineItem?.ordinal === "1.1.10",
      );
    });
    expect(createdExperience).toMatchObject({
      sourceProjectId: "10756",
      sourceProjectName: "Laar - Logistikzentrum Borghese",
      lineItem: expect.objectContaining({
        ordinal: "1.1.10",
        title: "Stahlbau Ueberladeplatz",
        unit: "to",
      }),
      recipe: expect.objectContaining({
        explicitUnitPrice: 2199.12,
      }),
    });

    await page.reload();
    await expect(
      page.getByText("Angebot Stahlbauarbeiten - konstruktiv"),
    ).toBeVisible();
    const restoredQuote = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.quotes?.find(
        (quote: { title?: string }) =>
          quote.title === "Angebot Stahlbauarbeiten - konstruktiv",
      );
    });
    expect(restoredQuote?.lineItems?.[0]).toMatchObject({
      unitPrice: 2199.12,
      unit: "to",
    });
    const restoredExperience = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.tenderExperiences?.find(
        (record: { lineItem?: { ordinal?: string } }) =>
          record.lineItem?.ordinal === "1.1.10",
      );
    });
    expect(restoredExperience?.recipe).toMatchObject({
      explicitUnitPrice: 2199.12,
    });

    await page.goto("/#/quotes");
    await page.getByLabel(/LV-Text.*Angebot.*einf.gen/).fill(`
Projekt : 10757 Neues Logistikzentrum
LV : 460060 Stahlbauarbeiten - konstruktiv
1 . Stahlbau
1.1 . Ueberladeplatz
1.1.10 . Stahlbau Ueberladeplatz
Ausfuehrung verzinkt
................ 3,000 to
`);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();
    await expect(
      page.getByText(/Vorschlag aus Laar - Logistikzentrum Borghese/),
    ).toBeVisible();
    await page.getByRole("button", { name: /Vorschlag/ }).click();
    await page.getByRole("button", { name: /Änderungen pr.fen/ }).click();
    await expect(page.getByText(/6\.597,36\s*€/).first()).toBeVisible();
  });

  test("measures a calibrated length from a local plan PDF", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");
    await page.getByPlaceholder(/LV-Text/).fill(`
Projekt : 22001 Wohnanlage Nord
LV : 927 Schlosserarbeiten
1 . Schlosserarbeiten
1.1 . Geländer und Handläufe
1.1.10 . Handlauf aus Edelstahl
Liefern und montieren
................ 20,000 m
1.1.20 . Gelaender aus Edelstahl
Liefern und montieren
................ 30,000 m
`);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();

    const planRow = page.getByRole("row").filter({ hasText: "1.1.10" });
    await expect(planRow).toHaveCount(1);
    await planRow.locator("summary").first().click();
    await expect(
      planRow.getByRole("button", { name: /Plan-PDF messen/ }),
    ).toBeVisible();
    await planRow
      .getByRole("button", { name: /Planmessung bearbeiten|Plan-PDF messen/ })
      .click();

    const planPdf = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    planPdf.text("Plan S-101 - Handlauf", 20, 20);
    planPdf.text("Gesamtlaenge: 10 m", 20, 30);
    planPdf.line(23.518519, 42.333333, 70.555556, 42.333333);
    planPdf.line(70.555556, 42.333333, 94.074074, 42.333333);
    planPdf.line(23.518519, 51.733333, 47.037037, 51.733333);
    const planPdfBuffer = Buffer.from(planPdf.output("arraybuffer"));
    const planPdfBase64 = planPdfBuffer.toString("base64");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\PLAN-S-101-Handlauf.pdf",
            name: "S-101-Handlauf.pdf",
            mimeType: "application/pdf",
          }),
        },
      });
    });
    await page.getByRole("dialog").locator('input[type="file"]').setInputFiles({
      name: "S-101-Handlauf.pdf",
      mimeType: "application/pdf",
      buffer: planPdfBuffer,
    });
    const measurementSurface = page.getByRole("img", {
      name: /Interaktive Planmess/,
    });
    await expect(measurementSurface).toBeVisible();
    const planDialog = page.getByRole("dialog");
    await expect(planDialog.getByText("Textvorschläge aus PDF")).toBeVisible();
    await expect(
      planDialog.getByRole("button", {
        name: "Textvorschlag als Messwert übernehmen",
      }),
    ).toBeVisible();
    await planDialog.getByPlaceholder(/Revision/).fill("C");
    await planDialog.getByPlaceholder("Plannummer").fill("S-101");
    await planDialog.getByPlaceholder(/Referenz/).fill("10");

    await measurementSurface.click({ position: { x: 100, y: 180 } });
    await measurementSurface.click({ position: { x: 300, y: 180 } });
    await expect(
      planDialog.getByText("Gerade Vektorpfade aus Plan"),
    ).toBeVisible();
    await planDialog
      .getByRole("button", { name: "Vektorpfad übernehmen" })
      .first()
      .click();
    await expect(
      planDialog.getByRole("button", { name: "Vektorpfad ausgewählt" }),
    ).toBeVisible();

    await expect(page.getByText("10 m", { exact: true }).first()).toBeVisible();
    await page
      .getByRole("button", { name: "Messwert übernehmen", exact: true })
      .click();
    await expect(
      page.getByLabel("Ermittelter Planwert der LV-Position 1.1.10"),
    ).toHaveValue("10");
    await planRow
      .getByLabel("Mengenart der Planmessung für LV-Position 1.1.10")
      .selectOption("partial");
    await planRow
      .getByLabel("Planbereich der Teilmenge für LV-Position 1.1.10")
      .fill("Abschnitt Nord");
    await planRow
      .getByLabel("Erwartete Planbereiche für LV-Position 1.1.10")
      .fill("Abschnitt Nord");
    await expect(planRow.getByText("Teilmenge", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/Beleg: S-101-Handlauf.pdf, Seite 1/),
    ).toBeVisible();
    await planRow.getByRole("checkbox").last().check();
    await expect(page.getByText(/Abweichung: -10 m \(-50 %\)/)).toBeVisible();
    await expect(planRow.getByText("Planmenge weicht ab")).toBeVisible();
    await expect(
      planRow.getByRole("button", { name: "Planmenge ins LV übernehmen" }),
    ).toBeVisible();
    await planRow
      .getByRole("button", { name: "Planmenge ins LV übernehmen" })
      .click();
    await expect(
      page.getByLabel("Menge für LV-Position 1.1.10", { exact: true }),
    ).toHaveValue("10");
    await page
      .getByLabel("Menge für LV-Position 1.1.10", { exact: true })
      .fill("20");

    const persistedPlanState = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return {
        documents: store.documents,
        reviews: store.tenderPlanReviews,
        calibrations: store.tenderPlanCalibrations,
      };
    });
    expect(persistedPlanState.reviews).toEqual([
      expect.objectContaining({
        tenderKey: "22001::927",
        documentId: expect.stringMatching(/^PLAN-[a-f0-9]{24}$/),
        measurement: expect.objectContaining({
          lineItemOrdinal: "1.1.10",
          quantity: 10,
          unit: "m",
          planNumber: "S-101",
          planRevision: "C",
          method: "vector",
          review: "confirmed",
          quantityScope: "partial",
          coverageLabel: "Abschnitt Nord",
        }),
        expectedCoverageLabels: ["Abschnitt Nord"],
        geometry: expect.objectContaining({
          workArea: expect.objectContaining({
            x: expect.any(Number),
            y: expect.any(Number),
            width: expect.any(Number),
            height: expect.any(Number),
          }),
          calibrationPoints: expect.arrayContaining([
            expect.objectContaining({
              x: expect.any(Number),
              y: expect.any(Number),
            }),
          ]),
          measurementPoints: expect.arrayContaining([
            expect.objectContaining({
              x: expect.any(Number),
              y: expect.any(Number),
            }),
          ]),
        }),
      }),
    ]);
    expect(persistedPlanState.documents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: persistedPlanState.reviews[0].documentId,
          title: "S-101-Handlauf.pdf",
          documentKind: "tender-plan",
          documentSource: "imported",
          documentPath:
            "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\PLAN-S-101-Handlauf.pdf",
          planNumber: "S-101",
          planRevision: "C",
          pageCount: 1,
        }),
      ]),
    );
    expect(persistedPlanState.calibrations).toEqual([
      expect.objectContaining({
        documentId: persistedPlanState.reviews[0].documentId,
        planNumber: "S-101",
        planRevision: "C",
        pageNumber: 1,
        calibrationPoints: expect.arrayContaining([
          expect.objectContaining({
            x: expect.any(Number),
            y: expect.any(Number),
          }),
        ]),
      }),
    ]);

    const secondPlanRow = page.getByRole("row").filter({ hasText: "1.1.20" });
    await secondPlanRow.locator("summary").first().click();
    await expect(
      secondPlanRow.getByRole("button", { name: /Plan-PDF messen/ }),
    ).toBeVisible();
    await secondPlanRow
      .getByRole("button", { name: /Plan-PDF messen/ })
      .click();
    await page.getByRole("dialog").locator('input[type="file"]').setInputFiles({
      name: "S-101-Handlauf.pdf",
      mimeType: "application/pdf",
      buffer: planPdfBuffer,
    });
    await expect(
      page.getByText(/Kalibrierung von S-101-Handlauf, Seite 1/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /L.*nge messen/ }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Abbrechen" }).click();

    await page.reload();
    await page.getByPlaceholder(/LV-Text/).fill(`
Projekt : 22001 Wohnanlage Nord
LV : 927 Schlosserarbeiten
1 . Schlosserarbeiten
1.1 . Geländer und Handläufe
1.1.10 . Handlauf aus Edelstahl
Liefern und montieren
................ 20,000 m
1.1.20 . Gelaender aus Edelstahl
Liefern und montieren
................ 30,000 m
`);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();
    const restoredPlanRow = page.getByRole("row").filter({ hasText: "1.1.10" });
    await restoredPlanRow.locator("summary").first().click();
    await expect(
      restoredPlanRow.getByLabel("Ermittelter Planwert der LV-Position 1.1.10"),
    ).toHaveValue("10");
    await expect(
      restoredPlanRow.getByLabel(
        "Mengenart der Planmessung für LV-Position 1.1.10",
      ),
    ).toHaveValue("partial");
    await expect(
      restoredPlanRow.getByLabel(
        "Planbereich der Teilmenge für LV-Position 1.1.10",
      ),
    ).toHaveValue("Abschnitt Nord");
    await expect(
      restoredPlanRow.getByText("Planumfang vollständig."),
    ).toBeVisible();
    await expect(restoredPlanRow.getByRole("checkbox").last()).toBeChecked();

    await page.evaluate((dataBase64) => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          readFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\PLAN-S-101-Handlauf.pdf",
            name: "S-101-Handlauf.pdf",
            mimeType: "application/pdf",
            size: window.atob(dataBase64).length,
            dataBase64,
          }),
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\PLAN-S-101-Handlauf.pdf",
            name: "S-101-Handlauf.pdf",
            mimeType: "application/pdf",
          }),
        },
      });
    }, planPdfBase64);
    await restoredPlanRow
      .getByRole("button", { name: "Gespeicherte Planmessung bearbeiten" })
      .click();
    const restoredMeasurementSurface = page.getByRole("img", {
      name: /Interaktive Planmess/,
    });
    await expect(restoredMeasurementSurface).toBeVisible();
    await expect(page.getByText("10 m", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Arbeitsbereich:/)).toBeVisible();
    await expect(restoredMeasurementSurface.locator("circle")).toHaveCount(4);
    await expect(restoredMeasurementSurface.locator("rect")).toHaveCount(1);
    await expect(page.getByLabel("Planzoom")).toHaveText("100 %");
    const planViewToolbar = page.getByRole("group", { name: "Planansicht" });
    await planViewToolbar.getByRole("button").nth(1).click();
    await expect(page.getByLabel("Planzoom")).toHaveText("125 %");
    await expect(page.getByText("10 m", { exact: true }).first()).toBeVisible();
    await planViewToolbar.getByRole("button").nth(0).click();
    await expect(page.getByLabel("Planzoom")).toHaveText("100 %");
    await page.getByRole("button", { name: "Verschieben" }).click();
    await restoredMeasurementSurface.click({ position: { x: 400, y: 180 } });
    await expect(restoredMeasurementSurface.locator("circle")).toHaveCount(4);
    await page.getByRole("button", { name: "Messen", exact: true }).click();
    await restoredMeasurementSurface.click({ position: { x: 400, y: 180 } });
    await expect(page.getByText("15 m", { exact: true })).toBeVisible();
    await planViewToolbar.getByRole("button").nth(2).click();
    await expect(page.getByText("15 m", { exact: true })).toBeVisible();
    await page
      .getByRole("button", { name: "Messwert übernehmen", exact: true })
      .click();
    await restoredPlanRow.getByRole("checkbox").last().check();

    await restoredPlanRow
      .getByRole("button", { name: "Weitere Teilmessung" })
      .click();
    const additionalDialog = page.getByRole("dialog");
    const additionalSurface = additionalDialog.getByRole("img", {
      name: /Interaktive Planmess/,
    });
    await expect(additionalSurface).toBeVisible({ timeout: 15000 });
    await expect(additionalSurface.locator("circle")).toHaveCount(2);
    await additionalDialog
      .getByRole("button", { name: /L.*nge messen/ })
      .click();
    await additionalSurface.click({ position: { x: 100, y: 220 } });
    await additionalSurface.click({ position: { x: 200, y: 220 } });
    await expect(
      additionalDialog.getByText("5 m", { exact: true }),
    ).toBeVisible();
    await additionalDialog
      .getByRole("button", { name: "Messwert übernehmen", exact: true })
      .click();
    await restoredPlanRow
      .getByLabel("Planbereich der Teilmenge für LV-Position 1.1.10")
      .fill("Abschnitt Süd");
    await restoredPlanRow
      .getByLabel("Erwartete Planbereiche für LV-Position 1.1.10")
      .fill("Abschnitt Nord, Abschnitt Süd");
    await restoredPlanRow.getByRole("checkbox").last().check();
    await expect(
      restoredPlanRow.getByText("Planumfang vollständig."),
    ).toBeVisible();
    await expect(
      restoredPlanRow.getByText(/Menge stimmt innerhalb der Toleranz/),
    ).toBeVisible();

    const updatedPlanState = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return {
        documentIds: store.documents
          .filter(
            (document: { documentKind?: string }) =>
              document.documentKind === "tender-plan",
          )
          .map((document: { id: string }) => document.id),
        reviewQuantities: store.tenderPlanReviews.map(
          (review: { measurement: { quantity: number } }) =>
            review.measurement.quantity,
        ),
        reviewScopes: store.tenderPlanReviews.map(
          (review: { measurement: { quantityScope?: string } }) =>
            review.measurement.quantityScope,
        ),
        coverageLabels: store.tenderPlanReviews.map(
          (review: { measurement: { coverageLabel?: string } }) =>
            review.measurement.coverageLabel,
        ),
        reviewIds: store.tenderPlanReviews.map(
          (review: { id: string }) => review.id,
        ),
      };
    });
    expect(updatedPlanState.documentIds).toEqual([
      persistedPlanState.reviews[0].documentId,
    ]);
    expect(updatedPlanState.reviewQuantities).toEqual([5, 15]);
    expect(updatedPlanState.reviewScopes).toEqual(["partial", "partial"]);
    expect(updatedPlanState.coverageLabels).toEqual([
      "Abschnitt Süd",
      "Abschnitt Nord",
    ]);
    expect(new Set(updatedPlanState.reviewIds).size).toBe(2);
    expect(updatedPlanState.reviewIds).toEqual(
      expect.arrayContaining([
        expect.stringContaining("partial-abschnitt-süd"),
        expect.stringContaining("partial-abschnitt-nord"),
      ]),
    );
  });

  test("stores local plan image OCR as proposed evidence", async ({ page }) => {
    const remoteOcrRequests: string[] = [];
    page.on("request", (request) => {
      if (
        /cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com/i.test(request.url())
      ) {
        remoteOcrRequests.push(request.url());
      }
    });
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");
    await page.getByPlaceholder(/LV-Text/).fill(`
Projekt : 22002 Wohnanlage West
LV : 928 Schlosserarbeiten
1 . Schlosserarbeiten
1.1 . Handläufe
1.1.10 . Handlauf Treppenhaus
Liefern und montieren
................ 12,000 m
`);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();

    const planRow = page.getByRole("row").filter({ hasText: "1.1.10" });
    await planRow.locator("summary").first().click();
    await planRow
      .getByRole("button", { name: /Planmessung bearbeiten|Plan-PDF messen/ })
      .click();

    const planPdf = new jsPDF();
    planPdf.setFontSize(16);
    planPdf.text("Plan S-220 - Handlauf Treppenhaus", 20, 20);
    planPdf.setFontSize(28);
    planPdf.text("Gesamtlaenge: 12 m", 20, 45);
    const planPdfBuffer = Buffer.from(planPdf.output("arraybuffer"));

    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\PLAN-S-220-Handlauf.pdf",
            name: "S-220-Handlauf.pdf",
            mimeType: "application/pdf",
          }),
        },
      });
    });
    const planDialog = page.getByRole("dialog");
    await planDialog.locator('input[type="file"]').setInputFiles({
      name: "S-220-Handlauf.pdf",
      mimeType: "application/pdf",
      buffer: planPdfBuffer,
    });
    await expect(planDialog.getByText("Textvorschläge aus PDF")).toBeVisible();
    await expect(
      planDialog.getByText(/Positionsbezug: Stark.*handlauf.*treppenhaus/),
    ).toBeVisible();
    await expect(
      planDialog
        .getByText(
          "Ein fachlich starker Treffer. Vor der Übernahme am Plan prüfen.",
        )
        .first(),
    ).toBeVisible();
    await expect(
      planDialog.getByRole("combobox", { name: "OCR-Ausrichtung" }),
    ).toHaveValue("0");
    await planDialog.getByRole("button", { name: "OCR-Bereich" }).click();
    const planSurface = planDialog.locator(
      'svg[aria-label^="Interaktive Planmess"]',
    );
    const planBounds = await planSurface.boundingBox();
    expect(planBounds).not.toBeNull();
    if (!planBounds) throw new Error("Planmessfläche ist nicht sichtbar.");
    await page.mouse.move(planBounds.x + 2, planBounds.y + 2);
    await page.mouse.down();
    await page.mouse.move(
      planBounds.x + planBounds.width - 2,
      planBounds.y + planBounds.height - 2,
    );
    await page.mouse.up();
    await expect(
      planDialog.getByText(
        "OCR-Bereich markiert. Nur dieser Planausschnitt wird erkannt.",
      ),
    ).toBeVisible();
    await planDialog.getByRole("button", { name: "Bildtext erkennen" }).click();
    await planDialog.getByRole("button", { name: "OCR abbrechen" }).click();
    await expect(planDialog.getByText("OCR wurde abgebrochen.")).toBeVisible();
    await expect(
      planDialog.getByText("OCR-Vorschläge aus Planbild"),
    ).toHaveCount(0);
    await planDialog.getByRole("button", { name: "Bildtext erkennen" }).click();
    await expect(
      planDialog.getByText("OCR-Vorschläge aus Planbild"),
    ).toBeVisible({ timeout: 30000 });
    await expect(
      planDialog.getByText(/1 passende OCR-Menge erkannt/),
    ).toBeVisible();
    await expect(
      planDialog.getByText("Sicherheit: Mittel").first(),
    ).toBeVisible();
    expect(remoteOcrRequests).toEqual([]);
    await planDialog.getByPlaceholder(/Revision/).fill("A");
    await planDialog.getByPlaceholder("Plannummer").fill("S-220");
    await planDialog
      .getByRole("button", { name: "OCR-Vorschlag als Messwert übernehmen" })
      .click();
    await expect(
      planDialog.getByText("12 m", { exact: true }).first(),
    ).toBeVisible();
    await planDialog
      .getByRole("button", { name: "Messwert übernehmen", exact: true })
      .click();

    await expect(
      page.getByLabel("Ermittelter Planwert der LV-Position 1.1.10"),
    ).toHaveValue("12");
    await expect(planRow.getByText("Text-/OCR-Vorschlag")).toBeVisible();
    await expect(planRow.getByText("Vorschlag, nicht geprüft")).toBeVisible();
    await expect(planRow.getByRole("checkbox").last()).not.toBeChecked();

    const storedTextProposal = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.tenderPlanReviews?.[0];
    });
    expect(storedTextProposal).toMatchObject({
      tenderKey: "22002::928",
      measurement: expect.objectContaining({
        lineItemOrdinal: "1.1.10",
        quantity: 12,
        unit: "m",
        method: "ocr",
        confidence: "medium",
        review: "proposed",
        revisionStatus: "current",
        evidenceNote: expect.stringContaining("lokale OCR aus Planbild"),
      }),
    });
    expect(storedTextProposal.measurement.evidenceNote).toContain(
      "Ausrichtung 0 Grad",
    );
    expect(storedTextProposal.measurement.evidenceNote).toContain(
      "markierter OCR-Ausschnitt",
    );
    expect(storedTextProposal.measurement.evidenceNote).toContain(
      "Positionsbezug: Stark",
    );

    await planRow
      .getByRole("button", { name: /Planmessung bearbeiten|Plan-PDF messen/ })
      .click();
    const secondDialog = page.getByRole("dialog");
    await secondDialog.locator('input[type="file"]').setInputFiles({
      name: "S-220-Handlauf.pdf",
      mimeType: "application/pdf",
      buffer: planPdfBuffer,
    });
    await secondDialog.getByPlaceholder(/Revision/).fill("A");
    await secondDialog.getByPlaceholder("Plannummer").fill("S-220");
    await secondDialog.getByPlaceholder(/Referenz/).fill("12");
    const secondSurface = page.getByRole("img", {
      name: /Interaktive Planmess/,
    });
    await secondSurface.click({ position: { x: 80, y: 120 } });
    await secondSurface.click({ position: { x: 320, y: 120 } });
    await secondDialog.getByRole("button", { name: /L.*nge messen/ }).click();
    await secondSurface.click({ position: { x: 80, y: 180 } });
    await secondSurface.click({ position: { x: 320, y: 180 } });
    await secondDialog
      .getByRole("button", { name: "Messwert übernehmen", exact: true })
      .click();
    await planRow.getByRole("checkbox").last().check();

    await expect(planRow.getByText("Manuelle Längenmessung")).toBeVisible();
    await expect(planRow.getByText("Geprüft", { exact: true })).toBeVisible();
    await expect(planRow.getByText("Weitere Planbelege")).toBeVisible();
    await expect(planRow.getByText("Text-/OCR-Vorschlag")).toBeVisible();
    await expect(
      planRow.getByText("Vorschlag, nicht geprüft", { exact: true }),
    ).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await planRow
      .getByRole("listitem")
      .filter({ hasText: "Text-/OCR-Vorschlag" })
      .getByRole("button", { name: /Planbeleg .* verwerfen/ })
      .click();
    await expect(planRow.getByText("Verworfen", { exact: true })).toBeVisible();
    const rejectedReviews = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return (store.tenderPlanReviews ?? []) as Array<{
        measurement: { method: string; review: string };
      }>;
    });
    expect(
      rejectedReviews.some(
        (review) =>
          review.measurement.method === "ocr" &&
          review.measurement.review === "rejected",
      ),
    ).toBe(true);
    expect(
      rejectedReviews.some(
        (review) =>
          review.measurement.method === "manual-length" &&
          review.measurement.review === "confirmed",
      ),
    ).toBe(true);
  });

  test("measures a closed vector area from a local plan PDF", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");
    await page.getByPlaceholder(/LV-Text/).fill(`
Projekt : 22002 Werkhalle West
LV : 928 Stahlbauarbeiten
1 . Stahlbauarbeiten
1.1 . Bodenplatten
1.1.30 . Abdeckblech Plattform
Liefern und montieren
................ 50,000 m2
`);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();

    const planRow = page.getByRole("row").filter({ hasText: "1.1.30" });
    await planRow.locator("summary").first().click();
    await planRow
      .getByRole("button", { name: /Planmessung bearbeiten|Plan-PDF messen/ })
      .click();

    const planPdf = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    planPdf.text("Plan S-201 - Plattform", 20, 20);
    planPdf.line(23.518519, 23.518519, 70.555556, 23.518519);
    planPdf.rect(23.518519, 42.333333, 47.037037, 23.518519);
    const planPdfBuffer = Buffer.from(planPdf.output("arraybuffer"));

    const planDialog = page.getByRole("dialog");
    await planDialog.locator('input[type="file"]').setInputFiles({
      name: "S-201-Plattform.pdf",
      mimeType: "application/pdf",
      buffer: planPdfBuffer,
    });
    const measurementSurface = planDialog.getByRole("img", {
      name: /Interaktive Planmess/,
    });
    await expect(measurementSurface).toBeVisible();
    await planDialog.getByPlaceholder(/Revision/).fill("A");
    await planDialog.getByPlaceholder("Plannummer").fill("S-201");
    await planDialog.getByPlaceholder(/Referenz/).fill("10");
    await measurementSurface.click({ position: { x: 100, y: 100 } });
    await measurementSurface.click({ position: { x: 300, y: 100 } });

    await expect(
      planDialog.getByText("Geschlossene Vektorflächen aus Plan"),
    ).toBeVisible();
    await planDialog
      .getByRole("button", { name: "Vektorfläche übernehmen" })
      .first()
      .click();
    await expect(
      planDialog.getByRole("button", { name: "Vektorfläche ausgewählt" }),
    ).toBeVisible();
    await expect(planDialog.getByText("50 m2", { exact: true })).toBeVisible();
    await planDialog
      .getByRole("button", { name: "Messwert übernehmen", exact: true })
      .click();

    await expect(
      planRow.getByLabel("Ermittelter Planwert der LV-Position 1.1.30"),
    ).toHaveValue("50");
    await expect(planRow.getByText("Vektorvorschlag")).toBeVisible();
    await planRow.getByRole("checkbox").last().check();

    const storedAreaReview = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.tenderPlanReviews?.[0];
    });
    expect(storedAreaReview).toEqual(
      expect.objectContaining({
        measurement: expect.objectContaining({
          lineItemOrdinal: "1.1.30",
          quantity: 50,
          unit: "m2",
          method: "vector",
          review: "confirmed",
        }),
        geometry: expect.objectContaining({
          measurementPoints: expect.arrayContaining([
            expect.objectContaining({ x: expect.any(Number) }),
          ]),
        }),
      }),
    );
    expect(storedAreaReview.geometry.measurementPoints).toHaveLength(4);
  });

  test("counts repeated closed vector symbols from a local plan PDF", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/quotes");
    await page.getByPlaceholder(/LV-Text/).fill(`
Projekt : 22003 Logistikhalle Ost
LV : 929 Schlosserarbeiten
1 . Schlosserarbeiten
1.1 . Anfahrschutz
1.1.40 . Rammschutzbuegel
Liefern und montieren
................ 3,000 St
`);
    await page.getByRole("button", { name: /LV pr.fen/ }).click();

    const planRow = page.getByRole("row").filter({ hasText: "1.1.40" });
    await planRow.locator("summary").first().click();
    await planRow
      .getByRole("button", { name: /Planmessung bearbeiten|Plan-PDF messen/ })
      .click();

    const planPdf = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    planPdf.text("Plan S-301 - Rammschutz", 20, 20);
    planPdf.rect(30, 40, 12, 8);
    planPdf.rect(60, 40, 12, 8);
    const symbolAngle = (37 * Math.PI) / 180;
    const symbolWidth = [
      12 * Math.cos(symbolAngle),
      12 * Math.sin(symbolAngle),
    ];
    const symbolHeight = [
      -8 * Math.sin(symbolAngle),
      8 * Math.cos(symbolAngle),
    ];
    planPdf.lines(
      [
        symbolWidth,
        symbolHeight,
        [-symbolWidth[0], -symbolWidth[1]],
        [-symbolHeight[0], -symbolHeight[1]],
      ],
      90,
      40,
      [1, 1],
      "S",
      true,
    );
    planPdf.rect(130, 40, 18, 8);
    const planPdfBuffer = Buffer.from(planPdf.output("arraybuffer"));

    const planDialog = page.getByRole("dialog");
    await planDialog.locator('input[type="file"]').setInputFiles({
      name: "S-301-Rammschutz.pdf",
      mimeType: "application/pdf",
      buffer: planPdfBuffer,
    });
    await expect(
      planDialog.getByText("Wiederholte Vektorsymbole aus Plan"),
    ).toBeVisible();
    await expect(planDialog.getByText("Symbolgruppe 1: 3 St")).toBeVisible();
    await planDialog.getByPlaceholder(/Revision/).fill("B");
    await planDialog.getByPlaceholder("Plannummer").fill("S-301");
    await planDialog
      .getByRole("button", { name: "Symbolgruppe übernehmen" })
      .click();
    await expect(
      planDialog.getByRole("button", { name: "Symbolgruppe ausgewählt" }),
    ).toBeVisible();
    await expect(
      planDialog.getByText("3 von 3 Vorkommen ausgewählt"),
    ).toBeVisible();
    await planDialog.getByLabel(/Vorkommen 2 bei x/).uncheck();
    await expect(
      planDialog.getByText("2 von 3 Vorkommen ausgewählt"),
    ).toBeVisible();
    await expect(
      planDialog.getByText("2 St", { exact: true }).first(),
    ).toBeVisible();
    await planDialog.getByLabel(/Vorkommen 2 bei x/).check();
    await expect(
      planDialog.getByText("3 St", { exact: true }).first(),
    ).toBeVisible();
    await planDialog
      .getByRole("button", { name: "Messwert übernehmen", exact: true })
      .click();

    await expect(
      planRow.getByLabel("Ermittelter Planwert der LV-Position 1.1.40"),
    ).toHaveValue("3");
    await expect(planRow.getByText("Vektorvorschlag")).toBeVisible();
    await planRow.getByRole("checkbox").last().check();

    const storedSymbolReview = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.tenderPlanReviews?.[0];
    });
    expect(storedSymbolReview).toEqual(
      expect.objectContaining({
        measurement: expect.objectContaining({
          lineItemOrdinal: "1.1.40",
          quantity: 3,
          unit: "St",
          method: "vector",
          review: "confirmed",
        }),
      }),
    );
    expect(storedSymbolReview.geometry.measurementPoints).toHaveLength(3);
    expect(storedSymbolReview.measurement.evidenceNote).toContain(
      "3 von 3 Vorkommen ausgewählt",
    );
  });

  test("deletes a local document entry", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");

    await page
      .getByPlaceholder("Dokumentname eingeben")
      .fill("E2E Beta Wegwerf-Dokument.pdf");
    await page.getByRole("button", { name: "Dokument anlegen" }).click();
    await expect(page.getByText("E2E Beta Wegwerf-Dokument.pdf")).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Datei E2E Beta Wegwerf-Dokument.pdf öffnen",
      }),
    ).toBeHidden();
    await expect(
      page.getByRole("button", {
        name: "Datei E2E Beta Wegwerf-Dokument.pdf neu zuordnen",
      }),
    ).toBeHidden();

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Beta Wegwerf-Dokument.pdf");
      await dialog.dismiss();
    });
    await page
      .getByRole("button", {
        name: "Eintrag E2E Beta Wegwerf-Dokument.pdf löschen",
      })
      .click();
    await expect(page.getByText("E2E Beta Wegwerf-Dokument.pdf")).toBeVisible();

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("E2E Beta Wegwerf-Dokument.pdf");
      await dialog.accept();
    });
    await page
      .getByRole("button", {
        name: "Eintrag E2E Beta Wegwerf-Dokument.pdf löschen",
      })
      .click();
    await expect(page.getByText("E2E Beta Wegwerf-Dokument.pdf")).toBeHidden();

    await page.reload();
    await expect(page.getByText("E2E Beta Wegwerf-Dokument.pdf")).toBeHidden();

    await page
      .getByPlaceholder("Dokumentname eingeben")
      .fill("E2E Beta Zweites Dokument.pdf");
    await page.getByRole("button", { name: "Dokument anlegen" }).click();
    await expect(page.getByText("DOK-002")).toBeVisible();
  });

  test("imports a local desktop document and keeps its metadata", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Beta Import.pdf"],
          }),
          readFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Desktop\\Beta Import.pdf",
            name: "Beta Import.pdf",
            mimeType: "application/pdf",
            size: 2048,
            dataBase64: "YmV0YQ==",
          }),
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Beta Import.pdf",
            name: "Beta Import.pdf",
            mimeType: "application/pdf",
          }),
          deleteImportedFile: async () => ({ ok: true, deleted: true }),
          fileExists: async () => ({ ok: true, exists: true }),
          openPath: async () => ({ ok: true }),
        },
      });
    });

    await page.getByRole("button", { name: "Datei importieren" }).click();
    await expect(page.getByText("Dokument wurde importiert.")).toBeVisible();
    await expect(page.getByText("Beta Import.pdf")).toBeVisible();
    await expect(page.getByText("Importiert").first()).toBeVisible();
    await expect(page.getByText("2 KB")).toBeVisible();
    await page
      .getByLabel("Kunde für Beta Import.pdf")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für Beta Import.pdf")
      .selectOption({ label: "Wohnhaus Südtor" });
    await expect(
      page.getByText("Kontext: Familie Müller / Wohnhaus Südtor"),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByText("Beta Import.pdf")).toBeVisible();
    await expect(page.getByLabel("Kunde für Beta Import.pdf")).toHaveValue(
      "KND-001",
    );
    await expect(page.getByLabel("Projekt für Beta Import.pdf")).toHaveValue(
      "PRJ-001",
    );
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          fileExists: async () => ({ ok: true, exists: true }),
          openPath: async () => ({ ok: true }),
        },
      });
    });
    await page
      .getByRole("button", { name: "Datei Beta Import.pdf öffnen" })
      .click();
    await expect(page.getByText("Datei wurde geöffnet.")).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Beta Import Neu.pdf"],
          }),
          readFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Desktop\\Beta Import Neu.pdf",
            name: "Beta Import Neu.pdf",
            mimeType: "application/pdf",
            size: 4096,
            dataBase64: "bmV1",
          }),
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Beta Import Neu.pdf",
            name: "Beta Import Neu.pdf",
            mimeType: "application/pdf",
          }),
          deleteImportedFile: async (targetPath: string) => {
            sessionStorage.setItem("deleted-imported-path", targetPath);
            return { ok: true, deleted: true };
          },
        },
      });
    });
    await page
      .getByRole("button", { name: "Datei Beta Import.pdf neu zuordnen" })
      .click();
    await expect(
      page.getByText("Dokument wurde neu zugeordnet."),
    ).toBeVisible();
    await expect(
      page.getByText("Importierte Datei neu zugeordnet"),
    ).toBeVisible();
    await expect(page.getByText("4 KB")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("deleted-imported-path")),
      )
      .toBe("C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Beta Import.pdf");

    await page.reload();
    await expect(page.getByText("Beta Import.pdf")).toBeVisible();
    await expect(
      page.getByText("Importierte Datei neu zugeordnet"),
    ).toBeVisible();
    await expect(page.getByText("4 KB")).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          deleteImportedFile: async (targetPath: string) => {
            sessionStorage.setItem("deleted-imported-path", targetPath);
            return { ok: true, deleted: true };
          },
        },
      });
    });
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", { name: "Eintrag Beta Import.pdf löschen" })
      .click();
    await expect(page.getByText("Beta Import.pdf")).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("deleted-imported-path")),
      )
      .toBe("C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Beta Import Neu.pdf");
  });

  test("marks a linked document as missing when the file is gone", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");
    await page.evaluate(() => {
      let dialogCount = 0;
      let fileCheckCount = 0;
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => {
            dialogCount += 1;
            return {
              canceled: false,
              filePaths: [
                dialogCount === 1
                  ? "C:\\Users\\Tester\\Desktop\\Verschobener Plan.pdf"
                  : "C:\\Users\\Tester\\Desktop\\Wiedergefundener Plan.pdf",
              ],
            };
          },
          fileExists: async () => {
            fileCheckCount += 1;
            return fileCheckCount === 1
              ? { ok: false, reason: "path_not_allowed" }
              : { ok: true, exists: false };
          },
          openPath: async () => ({ ok: false }),
        },
      });
    });

    await page.getByRole("button", { name: "Datei verlinken" }).click();
    await expect(page.getByText("Dokument wurde verlinkt.")).toBeVisible();
    await expect(page.getByText("Verschobener Plan.pdf")).toBeVisible();
    await expect(page.getByText("Verlinkt").first()).toBeVisible();

    await page
      .getByRole("button", { name: "Datei Verschobener Plan.pdf öffnen" })
      .click();
    await expect(
      page.getByText(
        "Die Datei muss aus Sicherheitsgründen einmal neu zugeordnet werden.",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Schließen" }).click();
    await expect(
      page.getByText(
        "Die Datei muss aus Sicherheitsgründen einmal neu zugeordnet werden.",
      ),
    ).toBeHidden();
    await page
      .getByRole("button", { name: "Datei Verschobener Plan.pdf öffnen" })
      .click();
    await expect(
      page.getByText(
        "Die verknüpfte Datei wurde nicht gefunden. Bitte neu zuordnen.",
      ),
    ).toBeVisible();
    await page.goto("/#/projects");
    await expect(
      page.getByRole("heading", { name: "Projekte", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Die verknüpfte Datei wurde nicht gefunden. Bitte neu zuordnen.",
      ),
    ).toBeHidden();
    await page.goto("/#/documents");

    await expect(page.getByText("Datei fehlt", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Datei Verschobener Plan.pdf neu zuordnen",
      }),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByText("Verschobener Plan.pdf")).toBeVisible();
    await expect(page.getByText("Datei fehlt", { exact: true })).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: [
              "C:\\Users\\Tester\\Desktop\\Wiedergefundener Plan.pdf",
            ],
          }),
          revokeFileAccess: async (targetPath: string) => {
            sessionStorage.setItem("revoked-linked-path", targetPath);
            return { ok: true, revoked: true };
          },
        },
      });
    });

    await page
      .getByRole("button", { name: "Datei Verschobener Plan.pdf neu zuordnen" })
      .click();
    await expect(
      page.getByText("Dokument wurde neu zugeordnet."),
    ).toBeVisible();
    await expect(page.getByText("Wiedergefundener Plan.pdf")).toBeVisible();
    await expect(page.getByText("Datei fehlt", { exact: true })).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("revoked-linked-path")),
      )
      .toBe("C:\\Users\\Tester\\Desktop\\Verschobener Plan.pdf");

    await page.reload();
    await expect(page.getByText("Wiedergefundener Plan.pdf")).toBeVisible();
    await expect(page.getByText("Datei fehlt", { exact: true })).toBeHidden();
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          deleteImportedFile: async () => {
            sessionStorage.setItem("linked-original-delete-attempt", "true");
            return { ok: true, deleted: true };
          },
          revokeFileAccess: async (targetPath: string) => {
            sessionStorage.setItem("revoked-linked-path", targetPath);
            return { ok: true, revoked: true };
          },
        },
      });
    });
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", {
        name: "Eintrag Wiedergefundener Plan.pdf löschen",
      })
      .click();
    await expect(page.getByText("Wiedergefundener Plan.pdf")).toBeHidden();
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem("linked-original-delete-attempt"),
      ),
    ).toBeNull();
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("revoked-linked-path")),
      )
      .toBe("C:\\Users\\Tester\\Desktop\\Wiedergefundener Plan.pdf");
  });

  test("removes a copied import when document metadata cannot be stored", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Nicht gespeichert.pdf"],
          }),
          readFile: async () => ({
            ok: true,
            name: "Nicht gespeichert.pdf",
            mimeType: "application/pdf",
            size: 1024,
            dataBase64: "YmV0YQ==",
          }),
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Nicht gespeichert.pdf",
            name: "Nicht gespeichert.pdf",
            mimeType: "application/pdf",
          }),
          deleteImportedFile: async (targetPath: string) => {
            sessionStorage.setItem("failed-import-cleanup-path", targetPath);
            return { ok: true, deleted: true };
          },
        },
      });
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === "bauplan_beta_store") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    });

    await page.getByRole("button", { name: "Datei importieren" }).click();
    await expect(
      page.getByRole("status").filter({
        hasText: "Die lokalen Daten konnten nicht gespeichert werden",
      }),
    ).toBeVisible();
    await expect(page.getByText("Nicht gespeichert.pdf")).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(() =>
          sessionStorage.getItem("failed-import-cleanup-path"),
        ),
      )
      .toBe(
        "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Nicht gespeichert.pdf",
      );
  });

  test("exports local quote and invoice beta records", async ({
    page,
  }, testInfo) => {
    const validQuoteDate = isoDateDaysFromNow(30);

    // This workflow starts with an already configured local company; the
    // first-login setup has its own dedicated test and must not intercept it.
    await page.evaluate(() => localStorage.setItem('bauplan_first_setup:offline-admin@bauplan.de', 'complete'));
    await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();

    await page.goto("/#/settings");
    await page
      .getByRole("textbox", {
        name: "Leistendes Unternehmen für Rechnungen",
        exact: true,
      })
      .fill("Bauplan Buddy GmbH");
    await page
      .getByLabel("Straße und Hausnummer leistendes Unternehmen für Rechnungen")
      .fill("Musterstraße 12");
    await page
      .getByLabel("Postleitzahl leistendes Unternehmen für Rechnungen")
      .fill("12345");
    await page
      .getByLabel("Ort leistendes Unternehmen für Rechnungen")
      .fill("Musterstadt");
    await page
      .getByLabel("ISO-Ländercode leistendes Unternehmen für Rechnungen")
      .fill("DE");
    await page
      .getByLabel("Steuernummer oder USt-IdNr. für Rechnungen")
      .fill("DE987654321");
    await page.getByLabel("Bankname für Rechnungen").fill("Bauplan Bank");
    await page
      .getByLabel("IBAN für Rechnungen")
      .fill("de02 1203 0000 0000 2020 51");
    await page.getByLabel("BIC für Rechnungen").fill("byladem1001");
    await page
      .getByLabel("Elektronische Verkäuferadresse für E-Rechnungen")
      .fill("DE987654321");
    await page
      .getByLabel("Scheme der elektronischen Verkäuferadresse")
      .fill("9930");
    await page.getByLabel("E-Rechnungs-Zielprofil").selectOption("XRECHNUNG");
    await expect(page.getByLabel("Zahlungsart für Rechnungen")).toHaveValue(
      "58",
    );
    await page
      .getByLabel("Zahlungshinweis für Rechnungen")
      .fill("Bitte Rechnungsnummer im Verwendungszweck angeben.");
    await page.getByLabel("Standard-Steuersatz für Rechnungen").fill("19");
    await page.getByLabel("Standard-Zahlungsziel in Tagen").fill("21");
    await page.reload();
    await expect(
      page.getByLabel("Steuernummer oder USt-IdNr. für Rechnungen"),
    ).toHaveValue("DE987654321");
    await expect(page.getByLabel("IBAN für Rechnungen")).toHaveValue(
      "DE02120300000000202051",
    );
    await expect(page.getByLabel("BIC für Rechnungen")).toHaveValue(
      "BYLADEM1001",
    );
    await expect(page.getByLabel("E-Rechnungs-Zielprofil")).toHaveValue(
      "XRECHNUNG",
    );
    await expect(
      page.getByLabel("Elektronische Verkäuferadresse für E-Rechnungen"),
    ).toHaveValue("DE987654321");
    await expect(
      page.getByLabel(
        "Straße und Hausnummer leistendes Unternehmen für Rechnungen",
      ),
    ).toHaveValue("Musterstraße 12");
    await expect(page.getByLabel("Standard-Zahlungsziel in Tagen")).toHaveValue(
      "21",
    );

    await page.goto("/#/quotes");
    await page
      .getByPlaceholder("Angebotstitel eingeben")
      .fill("E2E Export Angebot");
    await page.getByLabel('Kunde für neues Angebot auswählen', { exact: true }).selectOption({ label: 'KND-001 · Familie Müller' });
    await page.getByRole("button", { name: "Angebot anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Export Angebot")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für E2E Export Angebot")
      .selectOption({ label: "Wohnhaus Südtor" });
    await page
      .getByRole("button", { name: "Eintrag E2E Export Angebot bearbeiten" })
      .click();
    await page
      .getByLabel(/Betrag f.r E2E Export Angebot bearbeiten/)
      .fill("2000");
    await page
      .getByLabel("Positionen für E2E Export Angebot bearbeiten")
      .fill("Planung und Montage; 2; 1000; Pauschal");
    await page.getByLabel("Angebot gültig bis").fill("2026-05-01");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText(
        "Angebotsgültigkeit darf nicht vor dem Angebotsdatum liegen.",
      ),
    ).toBeVisible();
    await page.getByLabel("Angebot gültig bis").fill(validQuoteDate);
    await page.getByLabel("Zahlungsziel nach Rechnung in Tagen").fill("366");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText(
        "Bitte Angebotsgültigkeit, Zahlungsziel und Rabatt korrekt eingeben. Zahlungsziel darf maximal 365 Tage betragen.",
      ),
    ).toBeVisible();
    await page.getByLabel("Zahlungsziel nach Rechnung in Tagen").fill("21");
    await page.getByLabel("Angebotsrabatt in Prozent").fill("5");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText(`Angebot gültig bis ${validQuoteDate}.`),
    ).toBeVisible();
    await expect(
      page.getByText("Zahlungsziel nach Rechnung: 21 Tage."),
    ).toBeVisible();
    await expect(page.getByText("Angebotsrabatt: 5 %.")).toBeVisible();
    await expect(
      page.getByText("Planung und Montage - 2 Pauschal x 1.000,00 EUR"),
    ).toBeVisible();
    await expect(
      page.getByText(/Rabattbetrag:.*100.*Angebot nach Rabatt:.*1\.900/),
    ).toBeVisible();
    await page
      .getByLabel("Status für E2E Export Angebot")
      .selectOption("Angenommen");
    await page
      .getByRole("button", { name: "Rechnung aus E2E Export Angebot anlegen" })
      .click();
    await expect(
      page.getByText("Rechnung wurde aus dem Angebot lokal angelegt."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Rechnung aus E2E Export Angebot anlegen",
      }),
    ).toBeHidden();
    const quoteDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Eintrag E2E Export Angebot exportieren" })
      .click();
    const quoteDownload = await quoteDownloadPromise;
    expect(quoteDownload.suggestedFilename()).toContain("angebot");
    const quotePath = await quoteDownload.path();
    expect(quotePath).toBeTruthy();
    const quoteExport = JSON.parse(await readFile(quotePath!, "utf8"));
    expect(quoteExport.context).toMatchObject({
      customerTitle: "Familie Müller",
      projectTitle: "Wohnhaus Südtor",
      label: "Familie Müller / Wohnhaus Südtor",
    });
    expect(quoteExport.complianceStatus).toMatchObject({
      runtime: "desktop-local-storage",
      localExport: true,
      goBDApproved: false,
      eInvoiceReady: false,
      automaticBankSync: false,
      conditionsComplete: true,
    });

    expect(quoteExport.quoteDetails.quote).toMatchObject({
      validUntil: validQuoteDate,
      paymentTermsDays: 21,
      discountPercent: 5,
      baseAmount: 2000,
      discountAmount: 100,
      amountAfterDiscount: 1900,
      lineItems: expect.objectContaining({
        source: "line-items",
        netAmount: 2000,
        items: [
          expect.objectContaining({
            description: "Planung und Montage",
            quantity: 2,
            unitPrice: 1000,
            unit: "Pauschal",
            netAmount: 2000,
          }),
        ],
      }),
    });
    expect(quoteExport.record.lineItems[0]).toMatchObject({
      description: "Planung und Montage",
      quantity: 2,
      unitPrice: 1000,
      unit: "Pauschal",
    });
    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_print_settings",
        JSON.stringify({
          logoDataUrl:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAI0lEQVR4nGOU9bvBQApgIkk1w6gG4gATkergYFQDMYDkUAIADjsBY9XzZN0AAAAASUVORK5CYII=",
          logoName: "pdf-logo.png",
          logoSize: "small",
          logoPlacement: "beside",
        }),
      );
    });
    const quotePdfDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "PDF für E2E Export Angebot herunterladen",
      })
      .click();
    const quotePdfDownload = await quotePdfDownloadPromise;
    await quotePdfDownload.saveAs(
      testInfo.outputPath("angebot-layout-pruefung.pdf"),
    );
    expect(quotePdfDownload.suggestedFilename()).toBe(
      "bauplan-buddy-angebot-ANG-002.pdf",
    );
    const quotePdfStream = await quotePdfDownload.createReadStream();
    const quotePdfChunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      quotePdfStream?.on("data", (chunk) => quotePdfChunks.push(chunk));
      quotePdfStream?.on("end", resolve);
      quotePdfStream?.on("error", reject);
    });
    const quotePdfBuffer = Buffer.concat(quotePdfChunks);
    expect(quotePdfBuffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(quotePdfBuffer.toString("latin1")).toContain("/Subtype /Image");

    await page.goto("/#/invoices");
    await expect(
      page.getByText("Rechnung zu E2E Export Angebot"),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "Eintrag Rechnung zu E2E Export Angebot bearbeiten",
      })
      .click();
    await page
      .getByLabel("Käuferreferenz oder Leitweg-ID")
      .fill("04011000-1234512345-06");
    await page
      .getByLabel("Elektronische Adresse Rechnungsempfänger", { exact: true })
      .fill("04011000-1234512345-06");
    await page
      .getByLabel("Scheme elektronische Adresse Rechnungsempfänger")
      .fill("0204");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await page.reload();
    await expect(page.getByText("Erstellt aus Angebot ANG-002.")).toBeVisible();
    await expect(page.getByText("2.261,00 €")).toBeVisible();
    await expect(
      page.getByText("Pflichtangaben vollständig erfasst").first(),
    ).toBeVisible();
    await expect(
      page
        .getByLabel("Eintrag Rechnung zu E2E Export Angebot", { exact: true })
        .getByText(/E-Rechnung noch nicht bereit:/),
    ).toBeVisible();
    await expect(
      page.getByText("Kontext: Familie Müller / Wohnhaus Südtor").first(),
    ).toBeVisible();
    const generatedInvoiceDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Eintrag Rechnung zu E2E Export Angebot exportieren",
      })
      .click();
    const generatedInvoiceDownload = await generatedInvoiceDownloadPromise;
    const generatedInvoicePath = await generatedInvoiceDownload.path();
    expect(generatedInvoicePath).toBeTruthy();
    const generatedInvoiceExport = JSON.parse(
      await readFile(generatedInvoicePath!, "utf8"),
    );
    expect(generatedInvoiceExport.context).toMatchObject({
      quoteId: "ANG-002",
      quoteTitle: "E2E Export Angebot",
    });
    expect(generatedInvoiceExport.invoiceDetails.supplier).toMatchObject({
      name: "Bauplan Buddy GmbH",
      taxId: "DE987654321",
      electronicAddress: "DE987654321",
      electronicAddressScheme: "9930",
      postalAddress: {
        street: "Musterstraße 12",
        postalCode: "12345",
        city: "Musterstadt",
        countryCode: "DE",
      },
    });
    expect(generatedInvoiceExport.invoiceDetails.recipient).toMatchObject({
      address: expect.stringContaining("Kundenweg 4"),
      electronicAddress: "04011000-1234512345-06",
      electronicAddressScheme: "0204",
      buyerReference: "04011000-1234512345-06",
      postalAddress: {
        street: "Kundenweg 4",
        postalCode: "12345",
        city: "Musterstadt",
        countryCode: "DE",
      },
    });
    expect(generatedInvoiceExport.invoiceDetails.payment).toMatchObject({
      bankName: "Bauplan Bank",
      iban: "DE02120300000000202051",
      bic: "BYLADEM1001",
      meansCode: "58",
      note: "Bitte Rechnungsnummer im Verwendungszweck angeben.",
    });
    expect(
      generatedInvoiceExport.invoiceDetails.requiredFieldStatus,
    ).toMatchObject({
      complete: true,
      missing: [],
    });
    expect(generatedInvoiceExport.complianceStatus.eInvoiceReady).toBe(false);
    expect(
      generatedInvoiceExport.invoiceDetails.eInvoiceReadiness,
    ).toMatchObject({
      ready: false,
      standard: "EN16931",
      revision: "3.0.2",
      profile: "XRECHNUNG",
      validationPolicy: {
        standard: "EN16931",
        xrechnungVersion: "3.0.2",
        validatorEngineVersion: "1.6.3",
        validatorConfigurationRelease: "2026-08-31",
        cenRulesVersion: "1.3.16",
        javaRuntimeVersion: "21.0.12+8",
      },
      implementationIssueCount: 1,
      issues: expect.arrayContaining([
        expect.objectContaining({ code: "validator_not_configured" }),
      ]),
    });
    expect(
      generatedInvoiceExport.invoiceDetails.eInvoiceReadiness.issues,
    ).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "profile_not_selected" }),
        expect.objectContaining({ code: "line_unit_code_missing" }),
        expect.objectContaining({ code: "line_vat_category_missing" }),
        expect.objectContaining({ code: "buyer_reference_missing" }),
        expect.objectContaining({ code: "seller_electronic_address_missing" }),
        expect.objectContaining({ code: "buyer_electronic_address_missing" }),
      ]),
    );
    expect(
      generatedInvoiceExport.invoiceDetails.invoice.lineItems,
    ).toMatchObject({
      source: "line-items",
      netAmount: 1900,
      items: [
        expect.objectContaining({
          description: "Abrechnung zu Angebot ANG-002",
          quantity: 1,
          unitPrice: 1900,
          unit: "Pauschal",
          netAmount: 1900,
        }),
      ],
    });
    expect(generatedInvoiceExport.record.lineItems[0]).toMatchObject({
      description: "Abrechnung zu Angebot ANG-002",
      quantity: 1,
      unitPrice: 1900,
      unit: "Pauschal",
    });
    await expect(
      page.getByRole("button", {
        name: "PDF für Rechnung zu E2E Export Angebot herunterladen",
      }),
    ).toBeHidden();
    await page
      .getByLabel("Status für Rechnung zu E2E Export Angebot")
      .selectOption("Finalisiert");
    await expect(
      page
        .getByLabel("Eintrag Rechnung zu E2E Export Angebot", { exact: true })
        .getByText("Finalisierte Rechnung: Bearbeiten und Löschen gesperrt."),
    ).toBeVisible();
    const invoicePdfDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "PDF für Rechnung zu E2E Export Angebot herunterladen",
      })
      .click();
    const invoicePdfDownload = await invoicePdfDownloadPromise;
    await invoicePdfDownload.saveAs(
      testInfo.outputPath("rechnung-layout-pruefung.pdf"),
    );
    expect(invoicePdfDownload.suggestedFilename()).toMatch(
      /^bauplan-buddy-rechnung-RE-\d+\.pdf$/,
    );
    const invoicePdfStream = await invoicePdfDownload.createReadStream();
    const invoicePdfChunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      invoicePdfStream?.on("data", (chunk) => invoicePdfChunks.push(chunk));
      invoicePdfStream?.on("end", resolve);
      invoicePdfStream?.on("error", reject);
    });
    expect(
      Buffer.concat(invoicePdfChunks).subarray(0, 5).toString("ascii"),
    ).toBe("%PDF-");

    await page.goto("/#/invoices");
    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Export Rechnung");
    await page.getByLabel('Kunde für neue Rechnung auswählen', { exact: true }).selectOption({ label: 'KND-001 · Familie Müller' });
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Export Rechnung")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für E2E Export Rechnung")
      .selectOption({ label: "Wohnhaus Südtor" });
    await page
      .getByRole("button", { name: "Eintrag E2E Export Rechnung bearbeiten" })
      .click();
    await page
      .getByLabel("Betrag für E2E Export Rechnung bearbeiten")
      .fill("-100");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText(
        "Negative Rechnungsbeträge bitte über Gutschrift anlegen erfassen.",
      ),
    ).toBeVisible();
    await page
      .getByLabel("Betrag für E2E Export Rechnung bearbeiten")
      .fill("1000");
    await page
      .getByLabel("Positionen für E2E Export Rechnung bearbeiten")
      .fill("Rohbauarbeiten; 2; 500; Pauschal");
    await page
      .getByRole("textbox", { name: "Leistendes Unternehmen", exact: true })
      .fill("Bauplan Buddy GmbH");
    await page.getByLabel("Steuernummer oder USt-IdNr.").fill("DE123456789");
    await page
      .getByLabel("Straße und Hausnummer leistendes Unternehmen")
      .fill("Musterstraße 12");
    await page.getByLabel("Postleitzahl leistendes Unternehmen").fill("12345");
    await page.getByLabel("Ort leistendes Unternehmen").fill("Musterstadt");
    await page.getByLabel("ISO-Ländercode leistendes Unternehmen").fill("DE");
    await page
      .getByRole("textbox", { name: "Rechnungsempfänger", exact: true })
      .fill("Familie Müller");
    await page.getByLabel("Steuernummer oder USt-IdNr.").fill("DE123456789");
    await page
      .getByLabel("Straße und Hausnummer Rechnungsempfänger")
      .fill("Kundenweg 4");
    await page.getByLabel("Postleitzahl Rechnungsempfänger").fill("12345");
    await page.getByLabel("Ort Rechnungsempfänger").fill("Musterstadt");
    await page.getByLabel("ISO-Ländercode Rechnungsempfänger").fill("DE");
    await page.getByLabel("Rechnungsnummer").fill("RE-E2E-001");
    await page.getByLabel("Ausstellungsdatum").fill("2026-05-30");
    await page.getByLabel("Leistungsdatum").fill("2026-05-31");
    await expect(page.getByLabel("Zahlungsziel in Tagen")).toHaveValue("21");
    await expect(page.getByLabel(/F.lligkeitsdatum/)).toHaveValue("2026-06-20");
    await page.getByLabel("Zahlungsziel in Tagen").fill("30");
    await expect(page.getByLabel(/F.lligkeitsdatum/)).toHaveValue("2026-06-29");
    await page.getByLabel("Zahlungsziel in Tagen").fill("14");
    await page.getByLabel("Fälligkeitsdatum").fill("2026-05-29");
    await page.getByLabel("Steuersatz").fill("19");
    await page
      .getByLabel("Leistungsbeschreibung")
      .fill("Rohbauarbeiten nach Baufortschritt");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText(
        "Fälligkeitsdatum darf nicht vor dem Ausstellungsdatum liegen.",
      ),
    ).toBeVisible();
    await page.getByLabel("Fälligkeitsdatum").fill("2026-06-14");
    await page.getByLabel("Rabatt oder Skonto in Prozent").fill("3");
    await page.getByLabel("Skontofrist in Tagen").fill("366");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText(
        "Bitte Zahlungsziel, Rabatt und Skontofrist korrekt eingeben. Zahlungsziel und Skontofrist dürfen maximal 365 Tage betragen.",
      ),
    ).toBeVisible();
    await page.getByLabel("Skontofrist in Tagen").fill("21");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText(
        "Skontofrist darf nicht länger als das Zahlungsziel sein.",
      ),
    ).toBeVisible();
    await page.getByLabel("Skontofrist in Tagen").fill("7");
    await page.getByLabel("Steuersatz").fill("0");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText("Steuerhinweis bei 0 % Steuersatz"),
    ).toBeVisible();
    await page
      .getByLabel("Steuerbefreiungshinweis")
      .fill("Steuerfreie Leistung nach § 4 UStG.");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText("Pflichtangaben vollständig erfasst").first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Eintrag E2E Export Rechnung bearbeiten" })
      .click();
    await page.getByLabel("Steuersatz").fill("19");
    await page.getByLabel("Steuerbefreiungshinweis").fill("");
    await page.getByLabel("Rechnungsnummer").fill("Bitte ersetzen");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText("Fehlende Pflichtangaben: Rechnungsnummer."),
    ).toBeVisible();
    await page.getByLabel("Rechnungsnummer").fill("RE-001");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText(
        "Diese Rechnungsnummer ist bereits bei Abschlagsrechnung Rohbau vergeben.",
      ),
    ).toBeVisible();
    await page.getByLabel("Rechnungsnummer").fill("RE-E2E-001");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText("Pflichtangaben vollständig erfasst").first(),
    ).toBeVisible();
    await expect(page.getByText("Überfällig seit 2026-06-14.")).toBeVisible();
    await expect(
      page.getByText("Rohbauarbeiten - 2 Pauschal x 500,00 EUR"),
    ).toBeVisible();
    await expect(
      page.getByText("Zahlungsziel: 14 Tage.").first(),
    ).toBeVisible();
    await expect(
      page.getByText("Rabatt/Skonto: 3 % innerhalb 7 Tagen bis 2026-06-06."),
    ).toBeVisible();
    await expect(
      page.getByText(/Skontobetrag:\s*35,70\s*€,\s*Zahlbetrag bei Skonto:\s*1\.154,30\s*€/),
    ).toBeVisible();
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Mahnstufe 1");
      await dialog.accept();
    });
    await page
      .getByRole("button", {
        name: "Mahnung für E2E Export Rechnung erfassen",
      })
      .click();
    await expect(
      page.getByText("Mahnstufe 1 wurde lokal erfasst."),
    ).toBeVisible();
    await expect(page.getByText("Mahnstufe 1 seit")).toBeVisible();
    const reminderAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(reminderAuditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.reminder_recorded",
          details: expect.objectContaining({
            previousReminderLevel: 0,
            nextReminderLevel: 1,
          }),
        }),
      ]),
    );
    await page
      .getByLabel("Status für E2E Export Rechnung")
      .selectOption("Finalisiert");
    await expect(
      page
        .getByLabel("Eintrag E2E Export Rechnung", { exact: true })
        .getByText("Finalisierte Rechnung: Bearbeiten und Löschen gesperrt."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Eintrag E2E Export Rechnung bearbeiten",
      }),
    ).toBeHidden();
    await expect(
      page.getByRole("button", {
        name: "Eintrag E2E Export Rechnung löschen",
      }),
    ).toBeHidden();
    await page
      .getByRole("button", {
        name: "Gutschrift für E2E Export Rechnung anlegen",
      })
      .click();
    await expect(
      page.getByText("Gutschrift wurde lokal angelegt."),
    ).toBeVisible();
    await expect(page.getByText("Gutschrift zu RE-E2E-001")).toBeVisible();
    await expect(page.getByText("Gutschrift zu Rechnung RE-")).toBeVisible();
    const invoiceDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Eintrag E2E Export Rechnung exportieren" })
      .click();
    const invoiceDownload = await invoiceDownloadPromise;
    expect(invoiceDownload.suggestedFilename()).toContain("rechnung");
    const invoicePath = await invoiceDownload.path();
    expect(invoicePath).toBeTruthy();
    const invoiceExport = JSON.parse(await readFile(invoicePath!, "utf8"));
    expect(invoiceExport.context).toMatchObject({
      customerTitle: "Familie Müller",
      projectTitle: "Wohnhaus Südtor",
      label: "Familie Müller / Wohnhaus Südtor",
    });
    expect(invoiceExport.invoiceDetails.requiredFieldStatus).toMatchObject({
      complete: true,
      missing: [],
    });
    expect(invoiceExport.complianceStatus).toMatchObject({
      runtime: "desktop-local-storage",
      localExport: true,
      goBDApproved: false,
      eInvoiceReady: false,
      automaticBankSync: false,
      requiredFieldsComplete: true,
    });
    expect(invoiceExport.invoiceDetails.invoice).toMatchObject({
      number: "RE-E2E-001",
      issueDate: "2026-05-30",
      serviceDate: "2026-05-31",
      dueDate: "2026-06-14",
      paymentTermsDays: 14,
      discountPercent: 3,
      discountDays: 7,
      discountDueDate: "2026-06-06",
      serviceDescription: "Rohbauarbeiten nach Baufortschritt",
      netAmount: 1000,
      taxRate: 19,
      taxAmount: 190,
      grossAmount: 1190,
      discountAmount: 35.7,
      payableWithDiscount: 1154.3,
      lineItems: expect.objectContaining({
        source: "line-items",
        netAmount: 1000,
        items: [
          expect.objectContaining({
            description: "Rohbauarbeiten",
            quantity: 2,
            unitPrice: 500,
            unit: "Pauschal",
            netAmount: 1000,
          }),
        ],
      }),
      reminderLevel: 1,
    });
    expect(invoiceExport.record.lineItems[0]).toMatchObject({
      description: "Rohbauarbeiten",
      quantity: 2,
      unitPrice: 500,
      unit: "Pauschal",
    });
    expect(invoiceExport.invoiceDetails.invoice.finalizedAt).toBeTruthy();
    const correctionDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: /Eintrag Gutschrift zu RE-E2E-001 exportieren/,
      })
      .click();
    const correctionDownload = await correctionDownloadPromise;
    const correctionPath = await correctionDownload.path();
    expect(correctionPath).toBeTruthy();
    const correctionExport = JSON.parse(
      await readFile(correctionPath!, "utf8"),
    );
    expect(correctionExport.record.status).toBe("Gutschrift");
    expect(correctionExport.record.invoiceNumber).toMatch(/^GS-\d{3}$/);
    expect(correctionExport.record.amount).toBe(-1000);
    expect(correctionExport.invoiceDetails.invoice.correctionOfInvoiceId).toBe(
      invoiceExport.record.id,
    );
    expect(correctionExport.invoiceDetails.invoice.finalizedAt).toBeTruthy();
    const auditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(
      auditJournal.map((entry: { action: string }) => entry.action),
    ).toEqual(
      expect.arrayContaining([
        "invoice.created",
        "invoice.updated",
        "invoice.finalized",
        "invoice.correction_created",
      ]),
    );
    expect(
      auditJournal.find(
        (entry: { action: string }) =>
          entry.action === "invoice.correction_created",
      )?.details,
    ).toMatchObject({
      originalInvoiceId: invoiceExport.record.id,
      correctionAmount: -1000,
    });
    expect(
      auditJournal.every(
        (entry: { entryHash?: string; previousHash?: string }) =>
          typeof entry.entryHash === "string" &&
          entry.entryHash.startsWith("sha256-v2-"),
      ),
    ).toBe(true);
    expect(auditJournal[0].previousHash).toBe(auditJournal[1].entryHash);

    await page.goto("/#/settings");
    await page.getByLabel("Bankumsatzdatei auswählen").setInputFiles({
      name: "bankumsatz.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Datum;Name;Verwendungszweck;Betrag\n2026-06-01;"Familie Müller";"Zahlung RE-E2E-001, danke";"1.190,00"',
        "utf8",
      ),
    });
    await expect(
      page.getByText("Bankumsätze lokal importiert: 1, davon 1 zugeordnet."),
    ).toBeVisible();
    await expect(
      page.getByText("Zugeordnet automatisch: " + invoiceExport.record.id),
    ).toBeVisible();
    const bankTransactions = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("bauplan_beta_bank_transactions") || "[]",
      ),
    );
    expect(bankTransactions[0]).toMatchObject({
      amount: 1190,
      matchedInvoiceId: invoiceExport.record.id,
      matchedBy: "auto",
    });
    expect(bankTransactions[0].fingerprint).toMatch(/^fnv1a-/);
    await page.getByLabel("Bankumsatzdatei auswählen").setInputFiles({
      name: "bankumsatz.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Datum;Name;Verwendungszweck;Betrag\n2026-06-01;"Familie Müller";"Zahlung RE-E2E-001, danke";"1.190,00"',
        "utf8",
      ),
    });
    await expect(
      page.getByText(
        "Bankumsätze lokal importiert: 0, davon 0 zugeordnet. 1 bereits vorhandene Umsätze wurden übersprungen.",
      ),
    ).toBeVisible();
    const dedupedBankTransactions = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("bauplan_beta_bank_transactions") || "[]",
      ),
    );
    expect(dedupedBankTransactions).toHaveLength(1);
    await page.getByLabel("Bankumsatzdatei auswählen").setInputFiles({
      name: "bankumsatz-manuell.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Datum;Name;Verwendungszweck;Betrag\n2026-06-02;"Unbekannte Gegenpartei";"Abschlag Baustelle";"1.190,00"',
        "utf8",
      ),
    });
    await expect(
      page.getByText("Bankumsätze lokal importiert: 1, davon 0 zugeordnet."),
    ).toBeVisible();
    await page
      .getByLabel(/Bankumsatz vom 2026-06-02 .* zuordnen/)
      .selectOption(invoiceExport.record.id);
    await expect(
      page.getByText("Bankumsatz wurde lokal einer Rechnung zugeordnet."),
    ).toBeVisible();
    const manualMatchSelect = page.getByLabel(
      /Bankumsatz vom 2026-06-02 .* zuordnen/,
    );
    await manualMatchSelect.selectOption("");
    await expect(
      page.getByText("Bankumsatz-Zuordnung wurde entfernt."),
    ).toBeVisible();
    await manualMatchSelect.selectOption(invoiceExport.record.id);
    await expect(
      page.getByText("Bankumsatz wurde lokal einer Rechnung zugeordnet."),
    ).toBeVisible();
    await expect(
      page.getByText("Zugeordnet manuell: " + invoiceExport.record.id),
    ).toBeVisible();
    const manuallyMatchedTransactions = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("bauplan_beta_bank_transactions") || "[]",
      ),
    );
    expect(
      manuallyMatchedTransactions.find(
        (transaction: { date: string }) => transaction.date === "2026-06-02",
      ),
    ).toMatchObject({
      amount: 1190,
      matchedInvoiceId: invoiceExport.record.id,
      matchedBy: "manual",
    });
    const bankMatchAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(
      bankMatchAuditJournal.map((entry: { action: string }) => entry.action),
    ).toEqual(
      expect.arrayContaining([
        "invoice.bank_match_assigned",
        "invoice.bank_match_removed",
      ]),
    );
    expect(
      bankMatchAuditJournal.find(
        (entry: { action: string; details: Record<string, unknown> }) =>
          entry.action === "invoice.bank_match_assigned" &&
          entry.details.assignment === "automatic",
      )?.details,
    ).toMatchObject({
      matchRule: "invoice_reference",
      bankTransactionFingerprint: expect.stringMatching(/^fnv1a-/),
    });

    await page.reload();
    const auditFailureMatchSelect = page.getByLabel(
      /Bankumsatz vom 2026-06-02 .* zuordnen/,
    );
    await expect(auditFailureMatchSelect).toHaveValue(invoiceExport.record.id);
    await page.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === "bauplan_beta_audit_journal") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    });
    await auditFailureMatchSelect.selectOption("");
    await expect(
      page.getByText(
        "Das lokale Audit-Journal konnte nicht gespeichert werden. Die Bankumsatz-Änderung wurde nicht übernommen.",
      ),
    ).toBeVisible();
    await expect(auditFailureMatchSelect).toHaveValue(invoiceExport.record.id);
    const bankTransactionsAfterAuditFailure = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("bauplan_beta_bank_transactions") || "[]",
      ),
    );
    expect(bankTransactionsAfterAuditFailure).toEqual(
      manuallyMatchedTransactions,
    );
    const journalAfterBankAuditFailure = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(journalAfterBankAuditFailure).toEqual(bankMatchAuditJournal);

    await page.reload();
    const bankStorageFailureMatchSelect = page.getByLabel(
      /Bankumsatz vom 2026-06-02 .* zuordnen/,
    );
    await expect(bankStorageFailureMatchSelect).toHaveValue(
      invoiceExport.record.id,
    );
    await page.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === "bauplan_beta_bank_transactions") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    });
    await bankStorageFailureMatchSelect.selectOption("");
    await expect(
      page.getByText(
        "Die lokalen Bankumsätze konnten nicht gespeichert werden. Die Audit-Änderung wurde zurückgesetzt.",
      ),
    ).toBeVisible();
    await expect(bankStorageFailureMatchSelect).toHaveValue(
      invoiceExport.record.id,
    );
    const bankTransactionsAfterStorageFailure = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("bauplan_beta_bank_transactions") || "[]",
      ),
    );
    expect(bankTransactionsAfterStorageFailure).toEqual(
      manuallyMatchedTransactions,
    );
    const journalAfterBankStorageFailure = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(journalAfterBankStorageFailure).toEqual(bankMatchAuditJournal);

    await page.reload();
    await page.evaluate(() => {
      localStorage.setItem("bauplan_beta_bank_transactions", "{ungueltig");
    });
    await page.getByLabel("Bankumsatzdatei auswählen").setInputFiles({
      name: "bankumsatz-nach-speicherfehler.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Datum;Name;Verwendungszweck;Betrag\n2026-06-03;"Weitere Gegenpartei";"Weitere Zahlung";"1.190,00"',
        "utf8",
      ),
    });
    await expect(
      page.getByText(
        "Der lokale Bankumsatzspeicher ist beschädigt oder unvollständig. Die Änderung wurde blockiert.",
      ),
    ).toBeVisible();
    const rawBankStorageAfterBlockedImport = await page.evaluate(() =>
      localStorage.getItem("bauplan_beta_bank_transactions"),
    );
    expect(rawBankStorageAfterBlockedImport).toBe("{ungueltig");

    await page.goto("/#/invoices");
    const paymentWithInvalidBankStorage = page.getByLabel(
      "Status für E2E Export Rechnung",
    );
    await paymentWithInvalidBankStorage.selectOption("Bezahlt");
    await expect(
      page.getByText(
        "Der lokale Bankumsatzspeicher ist beschädigt oder unvollständig. Die Zahlungsbestätigung wurde blockiert.",
      ),
    ).toBeVisible();
    await expect(paymentWithInvalidBankStorage).toHaveValue("Finalisiert");
    await page.evaluate((transactions) => {
      localStorage.setItem(
        "bauplan_beta_bank_transactions",
        JSON.stringify(transactions),
      );
    }, manuallyMatchedTransactions);
    await page.reload();

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("zugeordnetem Bankumsatz");
      await dialog.accept();
    });
    await page
      .getByLabel("Status für E2E Export Rechnung")
      .selectOption("Bezahlt");
    await expect(
      page.getByText("Zahlung bestätigt: Bankzuordnung."),
    ).toBeVisible();
    const paidInvoice = await page.evaluate((invoiceId) => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.invoices.find(
        (invoice: { id: string }) => invoice.id === invoiceId,
      );
    }, invoiceExport.record.id);
    expect(paidInvoice).toMatchObject({
      status: "Bezahlt",
      paymentSource: "bank_match",
    });
    expect(paidInvoice.paidAt).toBeTruthy();
    const paidAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(paidAuditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.payment_confirmed",
          details: expect.objectContaining({
            nextStatus: "Bezahlt",
            paymentSource: "bank_match",
          }),
        }),
      ]),
    );

    await page.goto("/#/settings");
    const auditExportDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Rechnungs- und Audit-Export herunterladen",
      })
      .click();
    const auditExportDownload = await auditExportDownloadPromise;
    const auditExportPath = await auditExportDownload.path();
    expect(auditExportPath).toBeTruthy();
    const auditExport = JSON.parse(await readFile(auditExportPath!, "utf8"));
    expect(auditExport.type).toBe("desktop-beta-invoice-audit-export");
    expect(auditExport.notice).toContain("Keine GoBD");
    expect(auditExport.summary).toMatchObject({
      invoices: expect.any(Number),
      finalizedInvoices: expect.any(Number),
      corrections: expect.any(Number),
      auditEntries: expect.any(Number),
      bankTransactions: 2,
      matchedBankTransactions: 2,
      invoicesWithConditionWarnings: expect.any(Number),
    });
    expect(auditExport.invoices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: invoiceExport.record.id,
          invoiceDetails: expect.objectContaining({
            requiredFieldStatus: expect.objectContaining({ complete: true }),
          }),
        }),
      ]),
    );
    expect(auditExport.auditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: "invoice.finalized" }),
        expect.objectContaining({ action: "invoice.reminder_recorded" }),
        expect.objectContaining({ action: "invoice.payment_confirmed" }),
        expect.objectContaining({ action: "invoice.correction_created" }),
      ]),
    );
    expect(
      auditExport.invoices.find(
        (invoice: { id: string }) => invoice.id === invoiceExport.record.id,
      ).invoiceDetails.invoice,
    ).toMatchObject({
      paidAt: expect.any(String),
      paymentSource: "bank_match",
      lineItems: expect.objectContaining({
        source: "line-items",
        netAmount: 1000,
      }),
      reminderLevel: 1,
    });
    expect(auditExport.auditChain).toMatchObject({
      valid: true,
      checked: auditExport.auditJournal.length,
      invalidEntries: [],
    });
    expect(auditExport.bankTransactions[0]).toMatchObject({
      amount: 1190,
      matchedInvoiceId: invoiceExport.record.id,
      matchedBy: expect.stringMatching(/auto|manual/),
    });
    expect(auditExport.bankTransactions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ matchedBy: "auto" }),
        expect.objectContaining({ matchedBy: "manual" }),
      ]),
    );

    await page.goto("/#/invoices");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Zahlungsbestätigung");
      await dialog.accept();
    });
    await page
      .getByLabel("Status für E2E Export Rechnung")
      .selectOption("Finalisiert");
    await expect(
      page.getByText("Zahlungsbestätigung storniert."),
    ).toBeVisible();
    const reversedInvoice = await page.evaluate((invoiceId) => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.invoices.find(
        (invoice: { id: string }) => invoice.id === invoiceId,
      );
    }, invoiceExport.record.id);
    expect(reversedInvoice.status).toBe("Finalisiert");
    expect(reversedInvoice.paidAt).toBeUndefined();
    expect(reversedInvoice.paymentSource).toBeUndefined();
    expect(reversedInvoice.paymentReversedAt).toBeTruthy();
    const reversedAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(reversedAuditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.payment_reversed",
          details: expect.objectContaining({
            previousStatus: "Bezahlt",
            nextStatus: "Finalisiert",
            previousPaymentSource: "bank_match",
          }),
        }),
      ]),
    );
  });

  test("imports a CAMT.053 statement into the local bank matching flow", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/settings");

    const camtStatement = `<?xml version="1.0" encoding="UTF-8"?>
      <Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
        <BkToCstmrStmt><Stmt>
          <Ntry>
            <Amt Ccy="EUR">38080.00</Amt>
            <CdtDbtInd>CRDT</CdtDbtInd>
            <BookgDt><Dt>2026-07-29</Dt></BookgDt>
            <NtryDtls><TxDtls>
              <Refs><EndToEndId>RE-001</EndToEndId></Refs>
              <RltdPties><Dbtr><Nm>Goldbeck Bau GmbH</Nm></Dbtr></RltdPties>
              <RmtInf><Ustrd>Zahlung RE-001</Ustrd></RmtInf>
            </TxDtls></NtryDtls>
          </Ntry>
          <Ntry>
            <Amt Ccy="EUR">38080.00</Amt>
            <CdtDbtInd>DBIT</CdtDbtInd>
            <BookgDt><Dt>2026-07-30</Dt></BookgDt>
            <NtryDtls><TxDtls>
              <Refs><EndToEndId>RE-001</EndToEndId></Refs>
              <RltdPties><Cdtr><Nm>Lieferant GmbH</Nm></Cdtr></RltdPties>
              <RmtInf><Ustrd>Ausgang RE-001</Ustrd></RmtInf>
            </TxDtls></NtryDtls>
          </Ntry>
        </Stmt></BkToCstmrStmt>
      </Document>`;
    await page.getByLabel("Bankumsatzdatei auswählen").setInputFiles({
      name: "camt053-statement.xml",
      mimeType: "application/xml",
      buffer: Buffer.from(camtStatement, "utf8"),
    });

    await expect(
      page.getByText("Bankumsätze lokal importiert: 2, davon 1 zugeordnet."),
    ).toBeVisible();
    await expect(page.getByText("Goldbeck Bau GmbH")).toBeVisible();
    await expect(page.getByText("Zahlung RE-001 | RE-001")).toBeVisible();
    await expect(
      page.getByText("Zugeordnet automatisch: RE-001 (Rechnungsreferenz)"),
    ).toBeVisible();

    const transactions = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("bauplan_beta_bank_transactions") || "[]",
      ),
    );
    expect(transactions).toHaveLength(2);
    expect(
      transactions.find((item: { amount: number }) => item.amount > 0),
    ).toMatchObject({
      amount: 38080,
      matchedInvoiceId: "RE-001",
      matchedBy: "auto",
      matchRule: "invoice_reference",
    });
    const outgoingTransaction = transactions.find(
      (item: { amount: number }) => item.amount < 0,
    );
    expect(outgoingTransaction).toMatchObject({ amount: -38080 });
    expect(outgoingTransaction).not.toHaveProperty("matchedInvoiceId");
    expect(outgoingTransaction).not.toHaveProperty("matchedBy");
  });

  test("persists print layout settings and opens a print preview", async ({
    page,
  }) => {
    test.setTimeout(60000);

    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/settings");

    await page
      .getByLabel("Briefkopf für Drucklayout")
      .fill("Bauplan Buddy GmbH\nBeta-Allee 7\n10115 Berlin");
    await page
      .getByLabel("Brieffuß für Drucklayout")
      .fill("Steuernummer folgt\nDanke für Ihr Vertrauen.");
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "logo-test.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lqN1ZAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await page.getByLabel("Logogröße für Drucklayout").selectOption("large");
    await page
      .getByLabel("Logo-Position für Drucklayout")
      .selectOption("above");
    await page
      .getByLabel("Ausrichtung für Drucklayout")
      .selectOption("landscape");
    await page.getByLabel("Ränder für Drucklayout").selectOption("compact");
    const printPreview = page.getByRole("region", {
      name: "Drucklayout Vorschau",
    });
    await expect(page.getByText("Aktuelles Logo: logo-test.png")).toBeVisible();
    await expect(
      printPreview.getByRole("img", { name: "Logo logo-test.png" }),
    ).toBeVisible();
    await expect(printPreview.getByText("Bauplan Buddy GmbH")).toBeVisible();
    await expect(printPreview.getByText("Steuernummer folgt")).toBeVisible();
    const settingsPreviewPromise = page.waitForEvent("popup");
    await page
      .getByRole("button", { name: "Drucklayout-Vorschau öffnen" })
      .click();
    const settingsPreview = await settingsPreviewPromise;
    await settingsPreview.waitForLoadState("domcontentloaded");
    await expect(
      settingsPreview.getByText("Drucklayout-Vorschau"),
    ).toBeVisible();
    await expect(
      settingsPreview
        .getByText(
          "Ansicht für Briefkopf, Brieffuß, Papierformat und Druckränder.",
        )
        .first(),
    ).toBeVisible();
    await expect(
      settingsPreview.getByRole("img", { name: "Logo logo-test.png" }),
    ).toBeVisible();
    await expect(
      await settingsPreview
        .getByRole("img", { name: "Logo logo-test.png" })
        .getAttribute("class"),
    ).toContain("brand-logo-large");
    await expect(
      await settingsPreview.locator(".brand").getAttribute("class"),
    ).toContain("brand-above");
    await expect(
      settingsPreview.getByRole("button", {
        name: "Drucker-Einstellungen öffnen",
      }),
    ).toBeVisible();
    expect(
      await settingsPreview
        .locator("[onclick], [onmouseover], [onmouseout]")
        .count(),
    ).toBe(0);
    await settingsPreview.evaluate(() => {
      window.print = () => {
        document.body.dataset.printTriggered = "true";
      };
    });
    await settingsPreview
      .getByRole("button", { name: "Drucker-Einstellungen öffnen" })
      .click();
    await expect(settingsPreview.locator("body")).toHaveAttribute(
      "data-print-triggered",
      "true",
    );
    await settingsPreview.close();
    await expect(
      printPreview.getByText("A4, Querformat, schmale Ränder"),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Bauplan Buddy GmbH\nBeta-Allee 7\n10115 Berlin",
    );
    await expect(page.getByLabel("Brieffuß für Drucklayout")).toHaveValue(
      "Steuernummer folgt\nDanke für Ihr Vertrauen.",
    );
    await expect(page.getByText("Aktuelles Logo: logo-test.png")).toBeVisible();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toHaveValue(
      "large",
    );
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toHaveValue(
      "above",
    );
    await expect(page.getByLabel("Ausrichtung für Drucklayout")).toHaveValue(
      "landscape",
    );
    await expect(page.getByLabel("Ränder für Drucklayout")).toHaveValue(
      "compact",
    );

    await page.goto("/#/quotes");
    await page
      .getByPlaceholder("Angebotstitel eingeben")
      .fill("E2E Druck Angebot");
    await page.getByRole("button", { name: "Angebot anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Druck Angebot")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für E2E Druck Angebot")
      .selectOption({ label: "Wohnhaus Südtor" });
    await page
      .getByRole("button", { name: "Eintrag E2E Druck Angebot bearbeiten" })
      .click();
    await page
      .getByLabel("Positionen für E2E Druck Angebot bearbeiten")
      .fill("Druckangebot Position; 3; 250; Std");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText("Druckangebot Position - 3 Std x 250,00 EUR"),
    ).toBeVisible();
    const previewPromise = page.waitForEvent("popup");
    await page
      .getByRole("button", {
        name: "Eintrag E2E Druck Angebot Druckansicht öffnen",
      })
      .click();
    const preview = await previewPromise;
    await preview.waitForLoadState("domcontentloaded");
    await expect(preview.getByText("Bauplan Buddy GmbH")).toBeVisible();
    await expect(
      preview.getByRole("img", { name: "Logo logo-test.png" }),
    ).toBeVisible();
    await expect(
      await preview
        .getByRole("img", { name: "Logo logo-test.png" })
        .getAttribute("class"),
    ).toContain("brand-logo-large");
    await expect(
      await preview.locator(".brand").getAttribute("class"),
    ).toContain("brand-above");
    await expect(preview.getByText("E2E Druck Angebot")).toBeVisible();
    await expect(
      preview.getByRole("heading", { name: "Positionen" }),
    ).toBeVisible();
    await expect(preview.getByText("Druckangebot Position")).toBeVisible();
    await expect(preview.getByRole("cell", { name: "750,00 €" })).toBeVisible();
    await expect(preview.getByText("Familie Müller")).toBeVisible();
    await expect(preview.getByText("Wohnhaus Südtor")).toBeVisible();
    await expect(
      preview.getByText("A4, Querformat, schmale Ränder"),
    ).toBeVisible();
    await expect(
      preview.getByRole("button", {
        name: "Drucker-Einstellungen öffnen",
      }),
    ).toBeVisible();
    await preview.close();

    const quotePdfDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "PDF für E2E Druck Angebot herunterladen",
      })
      .click();
    const quotePdfDownload = await quotePdfDownloadPromise;
    expect(quotePdfDownload.suggestedFilename()).toMatch(
      /^bauplan-buddy-angebot-[a-zA-Z0-9_-]+\.pdf$/,
    );
    expect(await quotePdfDownload.failure()).toBeNull();

    await page.goto("/#/invoices");
    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Druck Rechnung");
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();
    await page
      .getByLabel("Kunde für E2E Druck Rechnung")
      .selectOption({ label: "Familie Müller" });
    await page
      .getByLabel("Projekt für E2E Druck Rechnung")
      .selectOption({ label: "Wohnhaus Südtor" });
    await page
      .getByRole("button", { name: "Eintrag E2E Druck Rechnung bearbeiten" })
      .click();
    await page
      .getByRole("textbox", { name: "Rechnungsempfänger", exact: true })
      .fill("Familie Müller");
    await page.getByLabel("Steuernummer oder USt-IdNr.").fill("DE123456789");
    await page
      .getByLabel("Straße und Hausnummer Rechnungsempfänger")
      .fill("Kundenweg 4");
    await page.getByLabel("Postleitzahl Rechnungsempfänger").fill("12345");
    await page.getByLabel("Ort Rechnungsempfänger").fill("Musterstadt");
    await page.getByLabel("ISO-Ländercode Rechnungsempfänger").fill("DE");
    await page
      .getByLabel("Positionen für E2E Druck Rechnung bearbeiten")
      .fill("Druckrechnung Position; 2; 400; Pauschal");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(
      page.getByText("Druckrechnung Position - 2 Pauschal x 400,00 EUR"),
    ).toBeVisible();
    const invoicePreviewPromise = page.waitForEvent("popup");
    await page
      .getByRole("button", {
        name: "Eintrag E2E Druck Rechnung Druckansicht öffnen",
      })
      .click();
    const invoicePreview = await invoicePreviewPromise;
    await invoicePreview.waitForLoadState("domcontentloaded");
    await expect(
      invoicePreview.locator(".brand").getByText("Bauplan Buddy GmbH"),
    ).toBeVisible();
    await expect(
      invoicePreview.getByRole("img", { name: "Logo logo-test.png" }),
    ).toBeVisible();
    await expect(
      await invoicePreview
        .getByRole("img", { name: "Logo logo-test.png" })
        .getAttribute("class"),
    ).toContain("brand-logo-large");
    await expect(
      await invoicePreview.locator(".brand").getAttribute("class"),
    ).toContain("brand-above");
    await expect(
      invoicePreview.getByRole("heading", { name: "E2E Druck Rechnung" }),
    ).toBeVisible();
    await expect(
      invoicePreview.getByRole("heading", { name: "Positionen" }),
    ).toBeVisible();
    await expect(
      invoicePreview.getByText("Druckrechnung Position"),
    ).toBeVisible();
    await expect(
      invoicePreview.getByRole("cell", { name: "800,00 €" }),
    ).toBeVisible();
    await expect(
      invoicePreview.getByText("Familie Müller", { exact: true }),
    ).toBeVisible();
    await expect(invoicePreview.getByText("Wohnhaus Südtor")).toBeVisible();
    await expect(
      invoicePreview.getByRole("button", {
        name: "Drucker-Einstellungen öffnen",
      }),
    ).toBeVisible();
    await invoicePreview.close();

    await page.goto("/#/settings");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Drucklayout wirklich zurücksetzen?");
      await dialog.dismiss();
    });
    await page
      .getByRole("button", { name: "Drucklayout zurücksetzen" })
      .click();
    await expect(page.getByText("Aktuelles Logo: logo-test.png")).toBeVisible();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toHaveValue(
      "large",
    );

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Drucklayout wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Drucklayout zurücksetzen" })
      .click();
    await expect(
      page.getByText("Drucklayout wurde auf Standardwerte zurückgesetzt."),
    ).toBeVisible();
    await expect(page.getByText("Logo optional")).toBeVisible();
    await expect(
      page.getByText("Optional: PNG, JPG oder WebP bis 1 MB."),
    ).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: logo-test.png")).toBeHidden();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Bauplan Buddy\nMusterstraße 12\n12345 Musterstadt",
    );
    await expect(page.getByLabel("Ausrichtung für Drucklayout")).toHaveValue(
      "portrait",
    );
    await expect(page.getByLabel("Ränder für Drucklayout")).toHaveValue(
      "normal",
    );
    await page.reload();
    await expect(
      page.getByText("Optional: PNG, JPG oder WebP bis 1 MB."),
    ).toBeVisible();
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "kein-logo.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("kein logo"),
    });
    await expect(
      page.getByText("Bitte ein Logo als PNG, JPG oder WebP auswählen."),
    ).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: kein-logo.txt")).toBeHidden();
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "zu-gross.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(1024 * 1024 + 1, 1),
    });
    await expect(
      page.getByText("Das Logo darf maximal 1 MB groß sein."),
    ).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: zu-gross.png")).toBeHidden();

    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "logo-entfernen.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lqN1ZAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await expect(
      page.getByText("Aktuelles Logo: logo-entfernen.png"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Logo entfernen" }).click();
    await expect(
      page.getByText("Logo wurde aus dem Drucklayout entfernt."),
    ).toBeVisible();
    await expect(
      page.getByText("Aktuelles Logo: logo-entfernen.png"),
    ).toBeHidden();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Bauplan Buddy\nMusterstraße 12\n12345 Musterstadt",
    );
  });

  test("keeps old print layout storage compatible with optional logos", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        runtimeErrors.push(message.text());
      }
    });

    await page.getByRole("button", { name: "Anmelden" }).click();

    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_print_settings",
        JSON.stringify({
          letterhead: "Altbestand GmbH\nBauweg 4",
          footer: "Alter Brieffuß",
          paperSize: "A4",
          orientation: "portrait",
          marginPreset: "normal",
        }),
      );
    });
    await page.goto("/#/settings");
    await expect(page.getByText("Logo optional")).toBeVisible();
    await expect(
      page.getByText("Optional: PNG, JPG oder WebP bis 1 MB."),
    ).toBeVisible();
    await expect(page.getByText("Aktuelles Logo")).toBeHidden();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Briefkopf für Drucklayout")).toHaveValue(
      "Altbestand GmbH\nBauweg 4",
    );
    await expect(page.getByLabel("Brieffuß für Drucklayout")).toHaveValue(
      "Alter Brieffuß",
    );

    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_print_settings",
        JSON.stringify({
          logoDataUrl: "data:image/svg+xml;base64,PHN2Zy8+",
          logoName: "bad.svg",
          logoSize: "large",
          logoPlacement: "above",
          letterhead: "Altbestand GmbH\nBauweg 4",
          footer: "Alter Brieffuß",
          paperSize: "A4",
          orientation: "portrait",
          marginPreset: "normal",
        }),
      );
    });
    await page.reload();
    await expect(page.getByText("Logo optional")).toBeVisible();
    await expect(page.getByText("Aktuelles Logo: bad.svg")).toBeHidden();
    await expect(page.getByRole("img", { name: "Logo bad.svg" })).toBeHidden();
    await expect(page.getByLabel("Logogröße für Drucklayout")).toBeHidden();
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toBeHidden();
    expect(runtimeErrors).toEqual([]);
  });

  test("exports and restores local beta data from settings", async ({
    page,
  }) => {
    test.slow();
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/projects");

    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("E2E Backup Projekt");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeVisible();

    await page.goto("/#/invoices");
    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Backup Rechnung");
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();

    await page.goto("/#/settings");
    await page.getByLabel("Bankumsatzdatei auswählen").setInputFiles({
      name: "backup-bank.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "date,name,purpose,amount\n2026-06-02,Backup Kunde,E2E Backup Rechnung,100",
        "utf8",
      ),
    });

    await page.goto("/#/documents");
    await page.evaluate(() => {
      let auditAnchor: { entryCount: number; headHash: string | null } | null =
        null;
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Backup Plan.pdf"],
          }),
          readFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Desktop\\Backup Plan.pdf",
            name: "Backup Plan.pdf",
            mimeType: "application/pdf",
            size: 4096,
            dataBase64: "ZG9rdW1lbnQ=",
          }),
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Backup Plan.pdf",
            name: "Backup Plan.pdf",
            mimeType: "application/pdf",
          }),
          deleteImportedFile: async (targetPath: string) => {
            sessionStorage.setItem("backup-reset-deleted-path", targetPath);
            return { ok: true, deleted: true };
          },
          inspectAuditAnchor: async (snapshot: {
            entryCount: number;
            headHash: string | null;
          }) => ({
            ok: true,
            status: auditAnchor
              ? auditAnchor.entryCount === snapshot.entryCount &&
                auditAnchor.headHash === snapshot.headHash
                ? "match"
                : "mismatch"
              : "uninitialized",
          }),
          initializeAuditAnchor: async (snapshot: {
            entryCount: number;
            headHash: string | null;
          }) => {
            auditAnchor = snapshot;
            return { ok: true, status: "initialized" };
          },
          advanceAuditAnchor: async (
            _previous: { entryCount: number; headHash: string | null },
            next: { entryCount: number; headHash: string | null },
          ) => {
            auditAnchor = next;
            return { ok: true, status: "advanced" };
          },
          replaceAuditAnchorForRestore: async (
            _previous: { entryCount: number; headHash: string | null },
            next: { entryCount: number; headHash: string | null },
          ) => {
            auditAnchor = next;
            return { ok: true, status: "replaced" };
          },
        },
      });
    });
    await page.getByRole("button", { name: "Datei importieren" }).click();
    await expect(page.getByText("Backup Plan.pdf")).toBeVisible();

    await page.goto("/#/settings");
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "backup-logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lqN1ZAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await expect(
      page.getByText("Aktuelles Logo: backup-logo.png"),
    ).toBeVisible();
    await page.getByLabel("Logogröße für Drucklayout").selectOption("small");
    await page
      .getByLabel("Logo-Position für Drucklayout")
      .selectOption("above");
    await page
      .getByRole("textbox", {
        name: "Leistendes Unternehmen für Rechnungen",
        exact: true,
      })
      .fill("Backup Bau GmbH");
    await page
      .getByLabel("Straße und Hausnummer leistendes Unternehmen für Rechnungen")
      .fill("Backupstraße 8");
    await page
      .getByLabel("Postleitzahl leistendes Unternehmen für Rechnungen")
      .fill("10115");
    await page
      .getByLabel("Ort leistendes Unternehmen für Rechnungen")
      .fill("Berlin");
    await page
      .getByLabel("ISO-Ländercode leistendes Unternehmen für Rechnungen")
      .fill("DE");
    await page
      .getByLabel("Steuernummer oder USt-IdNr. für Rechnungen")
      .fill("DE111222333");
    await page.getByLabel("Bankname für Rechnungen").fill("Backup Bank");
    await page.getByLabel("IBAN für Rechnungen").fill("DE44500105175407324931");
    await page.getByLabel("BIC für Rechnungen").fill("INGDDEFFXXX");
    await page
      .getByLabel("Elektronische Verkäuferadresse für E-Rechnungen")
      .fill("DE111222333");
    await page
      .getByLabel("Scheme der elektronischen Verkäuferadresse")
      .fill("9930");
    await page
      .getByLabel("E-Rechnungs-Zielprofil")
      .selectOption("EN16931_CORE");
    await page
      .getByLabel("Zahlungshinweis für Rechnungen")
      .fill("Zahlbar ohne Abzug nach Zahlungsziel.");
    await page.getByLabel("Standard-Steuersatz für Rechnungen").fill("7");
    await page.getByLabel("Standard-Zahlungsziel in Tagen").fill("10");
    await page.getByLabel("Lohnsatz in EUR pro Stunde").fill("72");
    await page.getByLabel("Gemeinkosten in Prozent").fill("15");
    await page.getByLabel("Risiko in Prozent").fill("5");
    await page.getByLabel("Marge in Prozent").fill("10");
    await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          ...store,
          tenderTabularProfiles: [
            {
              id: "custom-backupprofil",
              name: "Backup Tabellenprofil",
              customer: "Backup GU",
              headerAliases: {
                ordinal: ["positionscode"],
                title: ["leistungkompakt"],
                description: [],
                quantity: ["vordersatz"],
                unit: ["abrechnungseinheit"],
                unitPrice: ["bieterep"],
                totalPrice: [],
                type: [],
              },
            },
          ],
          quotes: [
            ...(store.quotes || []),
            {
              id: "ANG-BACKUP-BAD",
              title: "Backup Angebot mit falschen Konditionen",
              subtitle: "Altdaten",
              status: "Entwurf",
              amount: 1000,
              date: "2026-06-01",
              paymentTermsDays: 999,
              discountPercent: 150,
            },
          ],
          invoices: [
            ...(store.invoices || []),
            {
              id: "RE-BACKUP-BAD",
              title: "Backup Rechnung mit falschen Konditionen",
              subtitle: "Altdaten",
              status: "Offen",
              amount: 1000,
              date: "2026-06-01",
              supplierName: "Bauplan Buddy GmbH",
              supplierAddress: "Musterstraße 12\n12345 Musterstadt",
              supplierTaxId: "DE123456789",
              recipientName: "Familie Müller",
              recipientAddress: "Kundenweg 4\n12345 Musterstadt",
              invoiceNumber: "RE-BACKUP-BAD",
              serviceDate: "2026-06-01",
              dueDate: "2026-06-15",
              paymentTermsDays: 14,
              discountPercent: 3,
              discountDays: 21,
              serviceDescription: "Backup Konditionsprüfung",
              taxRate: 150,
            },
          ],
        }),
      );
    });
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Daten sichern" }).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();
    const backupStream = await download.createReadStream();
    const backupChunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      backupStream.on("data", (chunk) => backupChunks.push(Buffer.from(chunk)));
      backupStream.on("end", resolve);
      backupStream.on("error", reject);
    });
    const backupJson = JSON.parse(Buffer.concat(backupChunks).toString("utf8"));
    expect(backupJson.type).toBe("desktop-beta-backup");
    expect(backupJson.schemaVersion).toBe(13);
    expect(backupJson.companyArchiveReviews).toEqual([]);
    expect(backupJson.printSettings.logoName).toBe("backup-logo.png");
    expect(backupJson.printSettings.logoSize).toBe("small");
    expect(backupJson.printSettings.logoPlacement).toBe("above");
    expect(backupJson.printSettings.logoDataUrl).toContain(
      "data:image/png;base64,",
    );
    expect(backupJson.billingProfile).toMatchObject({
      supplierName: "Backup Bau GmbH",
      supplierAddress: "Backupstraße 8\n10115 Berlin\nDE",
      supplierPostalAddress: {
        street: "Backupstraße 8",
        postalCode: "10115",
        city: "Berlin",
        countryCode: "DE",
      },
      supplierTaxId: "DE111222333",
      bankName: "Backup Bank",
      iban: "DE44500105175407324931",
      bic: "INGDDEFFXXX",
      paymentNote: "Zahlbar ohne Abzug nach Zahlungsziel.",
      defaultTaxRate: 7,
      defaultPaymentTermsDays: 10,
    });
    expect(backupJson.calculationProfile).toEqual({
      laborRate: 72,
      overheadPercent: 15,
      riskPercent: 5,
      marginPercent: 10,
    });
    expect(backupJson.conditionCounts).toMatchObject({
      quotesWithWarnings: 1,
      invoicesWithWarnings: 1,
    });
    expect(
      backupJson.conditionCounts.incompleteInvoices,
    ).toBeGreaterThanOrEqual(1);
    expect(backupJson.auditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.created",
          entityType: "invoice",
        }),
      ]),
    );
    expect(backupJson.numbering.invoiceNext).toBeGreaterThan(1);
    expect(backupJson.numbering.creditNext).toBeGreaterThanOrEqual(1);
    expect(backupJson.bankTransactions).toHaveLength(1);
    expect(backupJson.bankTransactions[0]).toMatchObject({
      amount: 100,
      currency: "EUR",
    });
    expect(backupJson.documentFiles).toHaveLength(1);
    expect(backupJson.documentFiles[0].filename).toBe("Backup Plan.pdf");
    expect(backupJson.documentFiles[0].dataBase64).toBe("ZG9rdW1lbnQ=");
    expect(backupJson.store.tenderTabularProfiles).toEqual([
      expect.objectContaining({
        id: "custom-backupprofil",
        name: "Backup Tabellenprofil",
        customer: "Backup GU",
      }),
    ]);

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Lokale Daten wirklich zurücksetzen?");
      await dialog.dismiss();
    });
    await page
      .getByRole("button", { name: "Beispieldaten zurücksetzen" })
      .click();
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem("backup-reset-deleted-path"),
      ),
    ).toBeNull();
    await page.goto("/#/projects");
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeVisible();

    await page.goto("/#/settings");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Lokale Daten wirklich zurücksetzen?");
      await dialog.accept();
    });
    const resetReload = page.waitForEvent("load");
    await page
      .getByRole("button", { name: "Beispieldaten zurücksetzen" })
      .click();
    await resetReload;
    await expect
      .poll(() =>
        page.evaluate(() =>
          sessionStorage.getItem("backup-reset-deleted-path"),
        ),
      )
      .toBe("C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Backup Plan.pdf");
    await page.goto("/#/projects");
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeHidden();

    await page.goto("/#/settings");
    const {
      schemaVersion: _legacySchemaVersion,
      calculationProfile: _legacyCalculationProfile,
      ...legacyBackupJson
    } = backupJson;
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.accept();
    });
    const legacyBackupReload = page.waitForEvent("load");
    const legacyBackupInput = page.getByLabel("Datensicherung auswählen");
    await legacyBackupInput.setInputFiles({
      name: "legacy-backup-without-schema.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(legacyBackupJson), "utf8"),
    });
    await legacyBackupReload;
    await expect(page).toHaveURL(/\/#\/settings$/);
    await page.goto("/#/projects");
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeVisible();
    await page.goto("/#/quotes");
    await expect(
      page.getByRole("paragraph").filter({ hasText: "Backup Tabellenprofil" }),
    ).toBeVisible();
    await page.goto("/#/settings");
    await expect(page.getByLabel("Lohnsatz in EUR pro Stunde")).toHaveValue(
      "0",
    );

    await page.goto("/#/settings");
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Lokale Daten wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Beispieldaten zurücksetzen" })
      .click();
    await page.goto("/#/projects");
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeHidden();

    await page.goto("/#/settings");
    const manipulatedAuditBackup = {
      ...backupJson,
      auditJournal: backupJson.auditJournal.map(
        (entry: { details?: Record<string, unknown> }, index: number) =>
          index === 0
            ? {
                ...entry,
                details: {
                  ...entry.details,
                  nachtraeglichManipuliert: true,
                },
              }
            : entry,
      ),
    };
    const manipulatedAuditBackupInput = page.getByLabel(
      "Datensicherung auswählen",
    );
    await manipulatedAuditBackupInput.setInputFiles({
      name: "backup-with-manipulated-audit.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(manipulatedAuditBackup), "utf8"),
    });
    await expect(manipulatedAuditBackupInput).toHaveAttribute(
      "data-last-import-name",
      "backup-with-manipulated-audit.json",
    );
    await expect(
      page.getByText(
        "Diese Datensicherung enthält ein beschädigtes oder unvollständiges Audit-Journal und wurde nicht eingespielt.",
      ),
    ).toBeVisible();
    await page.goto("/#/projects");
    await expect(
      page.getByRole("heading", { name: "Projekte", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeHidden();

    await page.goto("/#/settings");
    await expect(
      page.getByRole("heading", { name: "Einstellungen", level: 1 }),
    ).toBeVisible();
    const invalidBankBackup = {
      ...backupJson,
      bankTransactions: [
        {
          ...backupJson.bankTransactions[0],
          currency: "USD",
        },
      ],
    };
    const invalidBankBackupInput = page.getByLabel("Datensicherung auswählen");
    let unexpectedBankBackupConfirmation = "";
    const rejectUnexpectedBankBackupConfirmation = async (dialog: Dialog) => {
      unexpectedBankBackupConfirmation = dialog.message();
      await dialog.dismiss();
    };
    page.on("dialog", rejectUnexpectedBankBackupConfirmation);
    await invalidBankBackupInput.setInputFiles({
      name: "backup-with-invalid-bank-transactions.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(invalidBankBackup), "utf8"),
    });
    await expect(invalidBankBackupInput).toHaveAttribute(
      "data-last-import-name",
      "backup-with-invalid-bank-transactions.json",
    );
    expect(unexpectedBankBackupConfirmation).toBe("");
    await expect(
      page.getByText(
        "Diese Datensicherung enthält beschädigte, doppelte oder nicht unterstützte Bankumsätze und wurde nicht eingespielt.",
      ),
    ).toBeVisible();
    page.off("dialog", rejectUnexpectedBankBackupConfirmation);
    await page.goto("/#/projects");
    await expect(
      page.getByRole("heading", { name: "Projekte", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeHidden();

    await page.goto("/#/settings");
    await expect(
      page.getByRole("heading", { name: "Einstellungen", level: 1 }),
    ).toBeVisible();
    const futureBackupInput = page.getByLabel("Datensicherung auswählen");
    await futureBackupInput.setInputFiles({
      name: "future-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          app: "Bauplan Buddy",
          type: "desktop-beta-backup",
          schemaVersion: backupJson.schemaVersion + 1,
          store: backupJson.store,
        }),
        "utf8",
      ),
    });
    await expect(futureBackupInput).toHaveAttribute(
      "data-last-import-name",
      "future-backup.json",
    );
    await expect(
      page.getByText(
        "Diese Datensicherung stammt aus einer neueren Version und kann mit dieser App nicht sicher eingespielt werden.",
      ),
    ).toBeVisible();
    await page.goto("/#/projects");
    await expect(
      page.getByRole("heading", { name: "Projekte", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeHidden();

    await page.goto("/#/settings");
    await expect(
      page.getByRole("heading", { name: "Einstellungen", level: 1 }),
    ).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          writeFile: async () => ({
            ok: false,
            message: "write blocked",
          }),
        },
      });
    });
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.accept();
    });
    const failingDocumentBackupReload = page.waitForEvent("load");
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "backup-with-failing-document-write.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backupJson), "utf8"),
    });
    await failingDocumentBackupReload;
    await expect(page).toHaveURL(/\/#\/settings$/);
    await expect(
      page.getByRole("heading", { name: "Einstellungen", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText(
        `${backupJson.documentFiles[0].documentId}: Dokumentdatei konnte nicht wiederhergestellt werden.`,
      ),
    ).toBeVisible();
    await page.goto("/#/documents");
    await expect(
      page.getByRole("heading", { name: "Dokumente", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("Backup Plan.pdf")).toBeVisible();
    await expect(
      page.getByText("Aus Datensicherung wiederhergestellt"),
    ).toBeHidden();

    await page.goto("/#/settings");
    await expect(
      page.getByRole("heading", { name: "Einstellungen", level: 1 }),
    ).toBeVisible();
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Lokale Daten wirklich zurücksetzen?");
      await dialog.accept();
    });
    await page
      .getByRole("button", { name: "Beispieldaten zurücksetzen" })
      .click();
    await page.goto("/#/projects");
    await expect(
      page.getByRole("heading", { name: "Projekte", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeHidden();

    await page.goto("/#/settings");
    await expect(
      page.getByRole("heading", { name: "Einstellungen", level: 1 }),
    ).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          writeFile: async (name: string) => {
            const writes = JSON.parse(
              localStorage.getItem("bauplan_backup_restore_writes") || "[]",
            );
            localStorage.setItem(
              "bauplan_backup_restore_writes",
              JSON.stringify([...writes, name]),
            );
            return {
              ok: true,
              path: `C:\\Users\\Tester\\Documents\\Bauplan Buddy\\${name}`,
              name,
              mimeType: "application/pdf",
            };
          },
        },
      });
    });

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.dismiss();
    });
    await page
      .getByLabel("Datensicherung auswählen")
      .setInputFiles(backupPath!);
    await expect(
      page.getByText("Datensicherung wurde nicht eingespielt."),
    ).toBeVisible();
    await page.goto("/#/projects");
    await expect(
      page.getByRole("heading", { name: "Projekte", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeHidden();

    await page.goto("/#/settings");
    await expect(
      page.getByRole("heading", { name: "Einstellungen", level: 1 }),
    ).toBeVisible();
    const restoreBackupJson = {
      ...backupJson,
      documentFiles: [
        ...backupJson.documentFiles,
        {
          documentId: "DOK-NOT-IN-STORE",
          filename: "orphan.pdf",
          source: "imported",
          size: 12,
          dataBase64: "b3JwaGFu",
        },
        {
          documentId: backupJson.documentFiles[0].documentId,
          filename: "../bad.exe",
          source: "imported",
          size: 12,
          dataBase64: "not valid base64!",
        },
        {
          documentId: backupJson.documentFiles[0].documentId,
          filename: "too-large.pdf",
          source: "imported",
          size: 30 * 1024 * 1024,
          dataBase64: "dG9vLWxhcmdl",
        },
      ],
    };
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.accept();
    });
    const invalidDocumentBackupReload = page.waitForEvent("load");
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "backup-with-invalid-document-files.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(restoreBackupJson), "utf8"),
    });
    await invalidDocumentBackupReload;
    await expect(page).toHaveURL(/\/#\/settings$/);

    await page.goto("/#/projects");
    await expect(
      page.getByText("E2E Backup Projekt", { exact: true }),
    ).toBeVisible();
    await page.goto("/#/quotes");
    await expect(
      page.getByText("Backup Angebot mit falschen Konditionen"),
    ).toBeVisible();
    await expect(page.getByText(/Konditionen prüfen:/)).toBeVisible();
    await page.goto("/#/invoices");
    await expect(
      page.getByText("Backup Rechnung mit falschen Konditionen"),
    ).toBeVisible();
    await expect(page.getByText(/Rechnungswerte prüfen:/)).toBeVisible();
    await page.goto("/#/documents");
    await expect(page.getByText("Backup Plan.pdf")).toBeVisible();
    await expect(
      page.getByText("Aus Datensicherung wiederhergestellt"),
    ).toBeVisible();
    await page.goto("/#/settings");
    await expect(
      page.getByText(
        "3 Dokumentdatei-Einträge aus der Datensicherung wurden wegen ungültiger Metadaten übersprungen.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText("Aktuelles Logo: backup-logo.png"),
    ).toBeVisible();
    const restoredAuditJournal = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_audit_journal") || "[]"),
    );
    expect(restoredAuditJournal).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "invoice.created",
          entityType: "invoice",
        }),
      ]),
    );
    const restoredNumbering = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_beta_numbering") || "{}"),
    );
    expect(restoredNumbering.invoiceNext).toBe(
      backupJson.numbering.invoiceNext,
    );
    expect(restoredNumbering.creditNext).toBe(backupJson.numbering.creditNext);
    const restoredBankTransactions = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("bauplan_beta_bank_transactions") || "[]",
      ),
    );
    expect(restoredBankTransactions).toHaveLength(1);
    expect(restoredBankTransactions[0].amount).toBe(100);
    const restoreWrites = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bauplan_backup_restore_writes") || "[]"),
    );
    expect(restoreWrites).toHaveLength(1);
    expect(restoreWrites[0]).toContain("Backup Plan.pdf");
    expect(restoreWrites[0]).not.toContain("orphan.pdf");
    expect(restoreWrites[0]).not.toContain("bad.exe");
    expect(restoreWrites[0]).not.toContain("too-large.pdf");
    await expect(page.getByLabel("Logogröße für Drucklayout")).toHaveValue(
      "small",
    );
    await expect(page.getByLabel("Logo-Position für Drucklayout")).toHaveValue(
      "above",
    );
    await expect(
      page.getByRole("textbox", {
        name: "Leistendes Unternehmen für Rechnungen",
        exact: true,
      }),
    ).toHaveValue("Backup Bau GmbH");
    await expect(
      page.getByLabel("Steuernummer oder USt-IdNr. für Rechnungen"),
    ).toHaveValue("DE111222333");
    await expect(page.getByLabel("Bankname für Rechnungen")).toHaveValue(
      "Backup Bank",
    );
    await expect(page.getByLabel("IBAN für Rechnungen")).toHaveValue(
      "DE44500105175407324931",
    );
    await expect(page.getByLabel("BIC für Rechnungen")).toHaveValue(
      "INGDDEFFXXX",
    );
    await expect(page.getByLabel("E-Rechnungs-Zielprofil")).toHaveValue(
      "EN16931_CORE",
    );
    await expect(
      page.getByLabel("Elektronische Verkäuferadresse für E-Rechnungen"),
    ).toHaveValue("DE111222333");
    await expect(
      page.getByLabel("Scheme der elektronischen Verkäuferadresse"),
    ).toHaveValue("9930");
    await expect(page.getByLabel("Zahlungshinweis für Rechnungen")).toHaveValue(
      "Zahlbar ohne Abzug nach Zahlungsziel.",
    );
    await expect(
      page.getByLabel("Standard-Steuersatz für Rechnungen"),
    ).toHaveValue("7");
    await expect(page.getByLabel("Standard-Zahlungsziel in Tagen")).toHaveValue(
      "10",
    );
    await expect(page.getByLabel("Lohnsatz in EUR pro Stunde")).toHaveValue(
      "72",
    );
    await expect(page.getByLabel("Gemeinkosten in Prozent")).toHaveValue("15");
    await expect(page.getByLabel("Risiko in Prozent")).toHaveValue("5");
    await expect(page.getByLabel("Marge in Prozent")).toHaveValue("10");
  });

  test("blocks protected exports on an audit anchor mismatch", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/invoices");
    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Prüfpunkt Konflikt");
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();

    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          inspectAuditAnchor: async () => ({
            ok: true,
            status: "mismatch",
          }),
          initializeAuditAnchor: async () => ({
            ok: false,
            reason: "already_initialized",
          }),
        },
      });
    });
    await page.goto("/#/settings");

    await page.getByRole("button", { name: "Daten sichern" }).click();
    await expect(
      page.getByText(/Datensicherung wurde blockiert, weil der geschützte/),
    ).toBeVisible();

    await page
      .getByRole("button", {
        name: "Rechnungs- und Audit-Export herunterladen",
      })
      .click();
    await expect(
      page.getByText(/Rechnungs- und Audit-Export wurde blockiert/),
    ).toBeVisible();

    const supportDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Supportbericht herunterladen" })
      .click();
    const supportDownload = await supportDownloadPromise;
    const supportPath = await supportDownload.path();
    expect(supportPath).toBeTruthy();
    const supportText = await readFile(supportPath!, "utf8");
    const support = JSON.parse(supportText);
    expect(support.auditCounts.protectedAnchor).toEqual(
      expect.objectContaining({
        required: true,
        available: true,
        valid: false,
        status: "mismatch",
      }),
    );
    expect(supportText).not.toContain("sha256-v2-");
    expect(supportText).not.toContain("fnv1a-");
    expect(supportText).not.toContain("invoice-audit-anchor.bin");
  });

  test("recovers an audit anchor mismatch only through a confirmed valid backup", async ({
    page,
  }) => {
    test.slow();
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/invoices");
    await page
      .getByPlaceholder("Rechnungstitel eingeben")
      .fill("E2E Prüfpunkt Recovery");
    await page.getByRole("button", { name: "Rechnung anlegen" }).click();
    await expect(page.getByText("E2E Prüfpunkt Recovery", { exact: true })).toBeVisible();

    await page.goto("/#/settings");
    const backupDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Daten sichern" }).click();
    const backupDownload = await backupDownloadPromise;
    const backupPath = await backupDownload.path();
    expect(backupPath).toBeTruthy();

    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          inspectAuditAnchor: async () => ({ ok: true, status: "mismatch" }),
          initializeAuditAnchor: async () => ({
            ok: false,
            reason: "already_initialized",
          }),
          replaceAuditAnchorForRestore: async () => ({
            ok: false,
            reason: "anchor_conflict",
          }),
          recoverAuditAnchorForRestore: async () => {
            sessionStorage.setItem("audit-recovery-called", "1");
            return { ok: true, status: "recovered" };
          },
        },
      });
    });

    let confirmationCount = 0;
    page.on("dialog", (dialog) => {
      confirmationCount += 1;
      void dialog.accept();
    });
    await page.getByLabel("Datensicherung auswählen").setInputFiles(backupPath!);
    await expect(page).toHaveURL(/#\/settings/);
    await expect
      .poll(() => confirmationCount)
      .toBe(2);
    expect(
      await page.evaluate(() => sessionStorage.getItem("audit-recovery-called")),
    ).toBe("1");
    await page.goto("/#/invoices");
    await expect(page.getByText("E2E Prüfpunkt Recovery", { exact: true })).toBeVisible();
  });

  test("removes restored document copies when workspace restore fails", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/settings");
    const backup = await page.evaluate(() => {
      const currentStore = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return {
        app: "Bauplan Buddy",
        type: "desktop-beta-backup",
        schemaVersion: 11,
        store: {
          ...currentStore,
          documents: [
            {
              id: "DOK-RESTORE-ROLLBACK",
              title: "Restore Rollback.pdf",
              subtitle: "Aus Sicherung",
              status: "Verfügbar",
              date: "2026-08-21",
              documentSource: "imported",
              documentPath: "C:\\Alt\\Restore Rollback.pdf",
            },
          ],
        },
        auditJournal: [],
        bankTransactions: [],
        companyArchiveReviews: [],
        documentFiles: [
          {
            documentId: "DOK-RESTORE-ROLLBACK",
            filename: "Restore Rollback.pdf",
            source: "imported",
            mimeType: "application/pdf",
            size: 4,
            dataBase64: "dGVzdA==",
          },
        ],
        eInvoiceFiles: [],
      };
    });
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          writeFile: async () => ({
            ok: true,
            path: "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Restore Rollback.pdf",
            name: "Restore Rollback.pdf",
            mimeType: "application/pdf",
          }),
          deleteImportedFile: async (targetPath: string) => {
            sessionStorage.setItem("restore-rollback-deleted-path", targetPath);
            return { ok: true, deleted: true };
          },
        },
      });
      const originalSetItem = Storage.prototype.setItem;
      let workspaceWriteBlocked = false;
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === "bauplan_beta_store" && !workspaceWriteBlocked) {
          workspaceWriteBlocked = true;
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return originalSetItem.call(this, key, value);
      };
    });
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "restore-rollback.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup), "utf8"),
    });

    await expect(
      page.getByText(
        "Die Datei konnte nicht als Datensicherung gelesen werden.",
      ),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          sessionStorage.getItem("restore-rollback-deleted-path"),
        ),
      )
      .toBe(
        "C:\\Users\\Tester\\Documents\\Bauplan Buddy\\Restore Rollback.pdf",
      );
    const restoredDocumentExists = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return Boolean(
        store.documents?.some(
          (item: { id?: string }) => item.id === "DOK-RESTORE-ROLLBACK",
        ),
      );
    });
    expect(restoredDocumentExists).toBe(false);
  });

  test("shows document file warnings during backup", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/documents");
    await page.evaluate(() => {
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          openFileDialog: async () => ({
            canceled: false,
            filePaths: ["C:\\Users\\Tester\\Desktop\\Fehlender Plan.pdf"],
          }),
          readFile: async () => ({
            ok: false,
            message: "Datei nicht gefunden",
          }),
          inspectAuditAnchor: async () => ({
            ok: true,
            status: "uninitialized",
          }),
          initializeAuditAnchor: async () => ({
            ok: true,
            status: "initialized",
          }),
        },
      });
    });

    await page.getByRole("button", { name: "Datei verlinken" }).click();
    await expect(page.getByText("Fehlender Plan.pdf")).toBeVisible();

    await page.goto("/#/settings");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Daten sichern" }).click();
    await downloadPromise;

    await expect(
      page.getByText("Datensicherung wurde mit 1 Dateihinweisen erstellt."),
    ).toBeVisible();
    await expect(
      page.getByText("Dateihinweise zur Datensicherung"),
    ).toBeVisible();
    await expect(
      page.getByText(/Datei konnte nicht in die Sicherung aufgenommen werden/),
    ).toBeVisible();
  });

  test("backs up complete E-invoice evidence and rejects changed artifacts", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    const finalizedAt = "2026-08-19T09:59:59.000Z";
    const finalizationAuditBase = {
      id: "AUD-EINV-BACKUP-FINALIZED",
      action: "invoice.finalized",
      entityType: "invoice",
      entityId: "RE-EINV-BACKUP",
      entityNumber: "RE-EINV-BACKUP",
      timestamp: "2026-08-19T10:00:00.000Z",
      details: { previousStatus: "Entwurf", nextStatus: "Finalisiert" },
    };
    const finalizationAudit = {
      ...finalizationAuditBase,
      entryHash: calculateLocalAuditHash(
        buildInvoiceAuditHashPayload(finalizationAuditBase),
      ),
    };
    await page.evaluate(async ({ finalizedAt, finalizationAudit }) => {
      const files = {
        "C:\\evidence\\invoice.xml": "PHhtbD5yZWNobnVuZzwveG1sPg==",
        "C:\\evidence\\report.xml": "PHJlcG9ydD5vazwvcmVwb3J0Pg==",
        "C:\\evidence\\report.html": "PGh0bWw+b2s8L2h0bWw+",
      };
      const sha256 = async (dataBase64: string) => {
        const bytes = Uint8Array.from(window.atob(dataBase64), (character) =>
          character.charCodeAt(0),
        );
        const digest = await window.crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("");
      };
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      const invoice = {
        id: "RE-EINV-BACKUP",
        title: "E-Rechnung Sicherung",
        subtitle: "Prüfkunde",
        status: "Finalisiert",
        amount: 119,
        date: "2026-08-19",
        invoiceNumber: "RE-EINV-BACKUP",
        finalizedAt,
        eInvoiceEvidence: {
          invoiceId: "RE-EINV-BACKUP",
          invoiceNumber: "RE-EINV-BACKUP",
          profile: "XRECHNUNG",
          accepted: true,
          validatedAt: "2026-08-19T10:00:00.000Z",
          invoiceXmlPath: "C:\\evidence\\invoice.xml",
          reportXmlPath: "C:\\evidence\\report.xml",
          reportHtmlPath: "C:\\evidence\\report.html",
          documentSha256: await sha256(files["C:\\evidence\\invoice.xml"]),
          reportXmlSha256: await sha256(files["C:\\evidence\\report.xml"]),
          reportHtmlSha256: await sha256(files["C:\\evidence\\report.html"]),
          policy: { validatorVersion: "1.6.0" },
        },
      };
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          ...store,
          invoices: [...(store.invoices || []), invoice],
        }),
      );
      localStorage.setItem(
        "bauplan_beta_audit_journal",
        JSON.stringify([finalizationAudit]),
      );
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          readFile: async (targetPath: keyof typeof files) => ({
            ok: Boolean(files[targetPath]),
            name: targetPath.split("\\").pop(),
            dataBase64: files[targetPath],
          }),
          writeFile: async (filename: string) => ({
            ok: true,
            path: `C:\\restored\\${filename}`,
          }),
          inspectAuditAnchor: async () => ({
            ok: true,
            status: "uninitialized",
          }),
          initializeAuditAnchor: async () => ({
            ok: true,
            status: "initialized",
          }),
        },
      });
    }, { finalizedAt, finalizationAudit });
    await page.goto("/#/settings");

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Daten sichern" }).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();
    const backup = JSON.parse(await readFile(backupPath!, "utf8"));
    expect(backup.schemaVersion).toBe(13);
    expect(backup.eInvoiceFileWarnings).toEqual([]);
    expect(backup.eInvoiceFiles).toHaveLength(3);
    expect(
      backup.eInvoiceFiles.map((file: { kind: string }) => file.kind),
    ).toEqual(
      expect.arrayContaining(["invoice-xml", "report-xml", "report-html"]),
    );

    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "backup-without-finalization-audit.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({ ...backup, auditJournal: [] }),
        "utf8",
      ),
    });
    await expect(
      page.getByText(
        "Diese Datensicherung enthält finalisierte Rechnungen ohne vollständig passende Audit-Nachweise und wurde nicht eingespielt.",
      ),
    ).toBeVisible();

    const changedBackup = {
      ...backup,
      eInvoiceFiles: backup.eInvoiceFiles.map(
        (file: { kind: string; dataBase64: string }) =>
          file.kind === "invoice-xml"
            ? { ...file, dataBase64: "PHhtbD52ZXJhZW5kZXJ0PC94bWw+" }
            : file,
      ),
    };
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("Datensicherung einspielen?");
      await dialog.accept();
    });
    const reload = page.waitForEvent("load");
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "backup-with-changed-einvoice.xml.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(changedBackup), "utf8"),
    });
    await reload;

    await expect(
      page.getByText(
        /E-Rechnungsnachweis wurde wegen fehlender oder veränderter Prüfdateien deaktiviert/,
      ),
    ).toBeVisible();
    const restoredEvidence = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.invoices.find(
        (invoice: { id: string }) => invoice.id === "RE-EINV-BACKUP",
      )?.eInvoiceEvidence;
    });
    expect(restoredEvidence).toBeUndefined();
  });

  test("removes partial E-invoice files after an incomplete restore", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.goto("/#/settings");
    const finalizedAt = "2026-08-21T09:59:59.000Z";
    const finalizationAuditBase = {
      id: "AUD-EINV-PARTIAL-FINALIZED",
      action: "invoice.finalized",
      entityType: "invoice",
      entityId: "RE-EINV-PARTIAL",
      entityNumber: "RE-EINV-PARTIAL",
      timestamp: "2026-08-21T10:00:00.000Z",
      details: { previousStatus: "Entwurf", nextStatus: "Finalisiert" },
    };
    const finalizationAudit = {
      ...finalizationAuditBase,
      entryHash: calculateLocalAuditHash(
        buildInvoiceAuditHashPayload(finalizationAuditBase),
      ),
    };
    const backup = await page.evaluate(async ({ finalizedAt, finalizationAudit }) => {
      const artifactData = {
        "invoice-xml": "PHhtbD5yZWNobnVuZzwveG1sPg==",
        "report-xml": "PHJlcG9ydD5vazwvcmVwb3J0Pg==",
        "report-html": "PGh0bWw+b2s8L2h0bWw+",
      } as const;
      const sha256 = async (dataBase64: string) => {
        const bytes = Uint8Array.from(window.atob(dataBase64), (character) =>
          character.charCodeAt(0),
        );
        const digest = await window.crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("");
      };
      const hashes = {
        "invoice-xml": await sha256(artifactData["invoice-xml"]),
        "report-xml": await sha256(artifactData["report-xml"]),
        "report-html": await sha256(artifactData["report-html"]),
      };
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      const invoice = {
        id: "RE-EINV-PARTIAL",
        title: "E-Rechnung Teilwiederherstellung",
        subtitle: "Prüfkunde",
        status: "Finalisiert",
        amount: 119,
        date: "2026-08-21",
        invoiceNumber: "RE-EINV-PARTIAL",
        finalizedAt,
        eInvoiceEvidence: {
          invoiceId: "RE-EINV-PARTIAL",
          invoiceNumber: "RE-EINV-PARTIAL",
          profile: "XRECHNUNG",
          accepted: true,
          validatedAt: "2026-08-21T10:00:00.000Z",
          invoiceXmlPath: "C:\\old\\invoice.xml",
          reportXmlPath: "C:\\old\\report.xml",
          reportHtmlPath: "C:\\old\\report.html",
          documentSha256: hashes["invoice-xml"],
          reportXmlSha256: hashes["report-xml"],
          reportHtmlSha256: hashes["report-html"],
          policy: { validatorVersion: "1.6.0" },
        },
      };

      return {
        app: "Bauplan Buddy",
        type: "desktop-beta-backup",
        schemaVersion: 11,
        store: { ...store, invoices: [...(store.invoices || []), invoice] },
        auditJournal: [finalizationAudit],
        bankTransactions: [],
        companyArchiveReviews: [],
        documentFiles: [],
        eInvoiceFiles: Object.entries(artifactData).map(
          ([kind, dataBase64]) => ({
            invoiceId: invoice.id,
            kind,
            filename: `${kind}.${kind === "report-html" ? "html" : "xml"}`,
            mimeType: kind === "report-html" ? "text/html" : "application/xml",
            size: window.atob(dataBase64).length,
            sha256: hashes[kind as keyof typeof hashes],
            dataBase64,
          }),
        ),
      };
    }, { finalizedAt, finalizationAudit });
    await page.evaluate(() => {
      let writeCount = 0;
      let auditAnchor: { entryCount: number; headHash: string | null } | null =
        null;
      Object.defineProperty(window, "desktop", {
        configurable: true,
        value: {
          isDesktop: true,
          writeFile: async (filename: string) => {
            writeCount += 1;
            return writeCount === 1
              ? {
                  ok: true,
                  path: `C:\\Users\\Tester\\Documents\\Bauplan Buddy\\${filename}`,
                }
              : { ok: false };
          },
          deleteEInvoiceArtifact: async (targetPath: string) => {
            sessionStorage.setItem("partial-einvoice-cleanup-path", targetPath);
            return { ok: true, deleted: true };
          },
          inspectAuditAnchor: async (snapshot: {
            entryCount: number;
            headHash: string | null;
          }) => ({
            ok: true,
            status: auditAnchor
              ? auditAnchor.entryCount === snapshot.entryCount &&
                auditAnchor.headHash === snapshot.headHash
                ? "match"
                : "mismatch"
              : "uninitialized",
          }),
          initializeAuditAnchor: async (snapshot: {
            entryCount: number;
            headHash: string | null;
          }) => {
            auditAnchor = snapshot;
            return { ok: true, status: "initialized" };
          },
          replaceAuditAnchorForRestore: async (
            _previous: { entryCount: number; headHash: string | null },
            next: { entryCount: number; headHash: string | null },
          ) => {
            auditAnchor = next;
            return { ok: true, status: "replaced" };
          },
        },
      });
    });
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByLabel("Datensicherung auswählen").setInputFiles({
      name: "partial-einvoice-restore.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup), "utf8"),
    });

    await expect(
      page.getByText(
        /E-Rechnungsnachweis wurde wegen fehlender oder veränderter Prüfdateien deaktiviert/,
      ),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          sessionStorage.getItem("partial-einvoice-cleanup-path"),
        ),
      )
      .toContain("einvoice-RE-EINV-PARTIAL-invoice-xml.xml");
    const restoredInvoice = await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      return store.invoices?.find(
        (invoice: { id?: string }) => invoice.id === "RE-EINV-PARTIAL",
      );
    });
    expect(restoredInvoice).toBeTruthy();
    expect(restoredInvoice.eInvoiceEvidence).toBeUndefined();
  });

  test("exports a support report without raw beta records", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      const store = JSON.parse(
        localStorage.getItem("bauplan_beta_store") || "{}",
      );
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          ...store,
          quotes: [
            ...(store.quotes || []),
            {
              id: "ANG-SUPPORT-BAD",
              title: "Supportbericht Rohdaten Angebot",
              subtitle: "Darf nicht im Supportbericht stehen",
              status: "Entwurf",
              amount: 1000,
              date: "2026-06-01",
              paymentTermsDays: 999,
              discountPercent: 150,
            },
          ],
          invoices: [
            ...(store.invoices || []),
            {
              id: "RE-SUPPORT-BAD",
              title: "Supportbericht Rohdaten Rechnung",
              subtitle: "Darf nicht im Supportbericht stehen",
              status: "Offen",
              amount: 1000,
              date: "2026-06-01",
              supplierName: "Bauplan Buddy GmbH",
              supplierAddress: "Musterstraße 12\n12345 Musterstadt",
              supplierTaxId: "DE123456789",
              recipientName: "Familie Müller",
              recipientAddress: "Kundenweg 4\n12345 Musterstadt",
              invoiceNumber: "RE-SUPPORT-BAD",
              serviceDate: "2026-06-01",
              dueDate: "2026-06-15",
              paymentTermsDays: 14,
              discountPercent: 3,
              discountDays: 21,
              serviceDescription: "Supportbericht Konditionsprüfung",
              taxRate: 150,
            },
          ],
        }),
      );
    });
    await page.goto("/#/settings");
    await page.getByLabel("Logo für Drucklayout auswählen").setInputFiles({
      name: "support-logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lqN1ZAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await page.getByLabel("Logogröße für Drucklayout").selectOption("large");
    await page
      .getByLabel("Logo-Position für Drucklayout")
      .selectOption("above");

    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Supportbericht herunterladen" })
      .click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];

    await new Promise<void>((resolve, reject) => {
      stream.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      stream.on("end", resolve);
      stream.on("error", reject);
    });

    const report = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    expect(report.type).toBe("desktop-beta-support-report");
    expect(report.version).toBe("0.0.2-beta.17");
    expect(report.dataCounts.projects).toBeGreaterThanOrEqual(1);
    expect(report.dataCounts.projectTimeEntries).toBe(0);
    expect(report.dataCounts.projectDirectCostEntries).toBe(0);
    expect(report.conditionCounts).toMatchObject({
      quotesWithWarnings: 1,
      invoicesWithWarnings: 1,
    });
    expect(report.conditionCounts.incompleteInvoices).toBeGreaterThanOrEqual(1);
    expect(report.documentCounts).toEqual({
      imported: 0,
      linked: 0,
      missing: 0,
      assigned: 1,
    });
    expect(report.printLayout).toMatchObject({
      paperSize: "A4",
      orientation: "portrait",
      marginPreset: "normal",
      hasLogo: true,
      logoSize: "large",
      logoPlacement: "above",
      hasLetterhead: true,
      hasFooter: true,
    });
    expect(report.bankImport).toMatchObject({
      transactions: 0,
      matched: 0,
    });
    expect(report.auditCounts).toMatchObject({
      chainValid: true,
      chainInvalidEntries: 0,
    });
    const reportJson = JSON.stringify(report);
    expect(reportJson).not.toContain("Wohnhaus Südtor");
    expect(reportJson).not.toContain("Supportbericht Rohdaten Angebot");
    expect(reportJson).not.toContain("Supportbericht Rohdaten Rechnung");
    expect(reportJson).not.toContain("Beta Import.pdf");
    expect(reportJson).not.toContain("admin@bauplan.de");
    expect(reportJson).not.toContain("support-logo.png");
    expect(reportJson).not.toContain("data:image");
    expect(reportJson).not.toContain("base64");
  });

  test("recovers from malformed local beta storage", async ({ page }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_user",
        JSON.stringify({
          email: "admin@bauplan.de",
          name: "Admin Beta",
          role: "Admin",
        }),
      );
      localStorage.setItem(
        "bauplan_offline_user",
        JSON.stringify({
          id: "offline-admin@bauplan.de",
          email: "admin@bauplan.de",
          firstName: "Admin",
          lastName: "",
          name: "Admin",
          role: "ADMIN",
          status: "ACTIVE",
          permissions: [],
        }),
      );
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          projects: "kaputt",
          quotes: [{ title: "Unvollständiges Angebot" }],
          invoices: null,
        }),
      );
    });

    await page.goto("/#/dashboard", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
    await expect(
      page.getByText("Wohnhaus Südtor", { exact: true }),
    ).toBeVisible();

    await page.goto("/#/settings");
    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Supportbericht herunterladen" })
      .click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain("supportbericht");
  });

  test("flags restored invoices with invalid local billing ranges", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      const invoice = {
        id: "RE-RANGE-001",
        title: "Importierte Rechnung mit falschen Werten",
        subtitle: "Wertebereich prüfen",
        status: "Offen",
        amount: 1000,
        date: "2026-06-01",
        supplierName: "Bauplan Buddy GmbH",
        supplierAddress: "Musterstraße 12\n12345 Musterstadt",
        supplierTaxId: "DE123456789",
        recipientName: "Familie Müller",
        recipientAddress: "Kundenweg 4\n12345 Musterstadt",
        invoiceNumber: "RE-RANGE-001",
        serviceDate: "2026-06-01",
        dueDate: "2026-05-31",
        paymentTermsDays: 14,
        discountPercent: 3,
        discountDays: 21,
        serviceDescription: "Prüfung importierter Rechnungsdaten",
        taxRate: 150,
      };
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          projects: [],
          quotes: [],
          invoices: [invoice],
          customers: [],
          appointments: [],
          documents: [],
        }),
      );
    });

    await page.goto("/#/invoices");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("Importierte Rechnung mit falschen Werten"),
    ).toBeVisible();
    await expect(page.getByText("Pflichtangaben unvollständig:")).toBeVisible();
    await expect(page.getByText(/Steuersatz/)).toBeVisible();
    await expect(page.getByText(/Skontofrist/)).toBeVisible();
    await expect(page.getByText(/Fälligkeitsdatum/)).toBeVisible();
    await expect(page.getByText(/Rechnungswerte prüfen:/)).toBeVisible();
    await expect(
      page.getByText(/Steuersatz außerhalb des erlaubten Bereichs/),
    ).toBeVisible();
    await expect(
      page.getByText(/Skontofrist länger als Zahlungsziel/),
    ).toBeVisible();
    await expect(
      page.getByText("Rabatt/Skonto: 3 % innerhalb 21 Tagen"),
    ).toHaveCount(0);
    const invalidInvoiceDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Eintrag Importierte Rechnung mit falschen Werten exportieren",
      })
      .click();
    const invalidInvoiceDownload = await invalidInvoiceDownloadPromise;
    const invalidInvoicePath = await invalidInvoiceDownload.path();
    expect(invalidInvoicePath).toBeTruthy();
    const invalidInvoiceExport = JSON.parse(
      await readFile(invalidInvoicePath!, "utf8"),
    );
    expect(invalidInvoiceExport.complianceStatus.requiredFieldsComplete).toBe(
      false,
    );
    expect(invalidInvoiceExport.complianceStatus.conditionsComplete).toBe(
      false,
    );
    expect(invalidInvoiceExport.invoiceDetails.invoice).toMatchObject({
      taxRate: 19,
      paymentTermsDays: 14,
      discountPercent: 3,
      discountDays: null,
      requiredConditionsComplete: false,
    });
    expect(invalidInvoiceExport.invoiceDetails.invoice).not.toHaveProperty(
      "discountDueDate",
    );
    expect(
      invalidInvoiceExport.invoiceDetails.invoice.conditionWarnings,
    ).toEqual(
      expect.arrayContaining([
        "Steuersatz außerhalb des erlaubten Bereichs",
        "Skontofrist länger als Zahlungsziel",
      ]),
    );
  });

  test("creates invoices safely from restored quotes with invalid conditions", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.evaluate(() => {
      localStorage.setItem(
        "bauplan_beta_billing_profile",
        JSON.stringify({
          supplierName: "Bauplan Buddy GmbH",
          supplierAddress: "Musterstraße 12\n12345 Musterstadt",
          supplierTaxId: "DE123456789",
          bankName: "",
          iban: "",
          bic: "",
          paymentNote: "",
          defaultTaxRate: 19,
          defaultPaymentTermsDays: 14,
        }),
      );
      localStorage.setItem(
        "bauplan_beta_store",
        JSON.stringify({
          projects: [],
          customers: [],
          quotes: [
            {
              id: "ANG-BAD-001",
              title: "Importiertes Angebot mit falschem Rabatt",
              subtitle: "Altdaten",
              status: "Angenommen",
              amount: 1000,
              date: "2026-06-01",
              quoteValidUntil: "2026-07-01",
              paymentTermsDays: 999,
              discountPercent: 150,
            },
          ],
          invoices: [],
          appointments: [],
          documents: [],
        }),
      );
    });

    await page.goto("/#/quotes");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("Importiertes Angebot mit falschem Rabatt"),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Konditionen prüfen: Zahlungsziel außerhalb des erlaubten Bereichs, Rabatt außerhalb des erlaubten Bereichs.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText("Zahlungsziel nach Rechnung: 999 Tage."),
    ).toHaveCount(0);
    await expect(page.getByText("Angebotsrabatt: 150 %.")).toHaveCount(0);
    const invalidQuoteDownloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Eintrag Importiertes Angebot mit falschem Rabatt exportieren",
      })
      .click();
    const invalidQuoteDownload = await invalidQuoteDownloadPromise;
    const invalidQuotePath = await invalidQuoteDownload.path();
    expect(invalidQuotePath).toBeTruthy();
    const invalidQuoteExport = JSON.parse(
      await readFile(invalidQuotePath!, "utf8"),
    );
    expect(invalidQuoteExport.complianceStatus.conditionsComplete).toBe(false);
    expect(invalidQuoteExport.quoteDetails.quote).toMatchObject({
      paymentTermsDays: null,
      discountPercent: 0,
      discountAmount: null,
      amountAfterDiscount: 1000,
      requiredConditionsComplete: false,
    });
    expect(invalidQuoteExport.quoteDetails.quote.conditionWarnings).toEqual(
      expect.arrayContaining([
        "Zahlungsziel außerhalb des erlaubten Bereichs",
        "Rabatt außerhalb des erlaubten Bereichs",
      ]),
    );
    await page
      .getByRole("button", {
        name: "Rechnung aus Importiertes Angebot mit falschem Rabatt anlegen",
      })
      .click();
    await expect(
      page.getByText("Rechnung wurde aus dem Angebot lokal angelegt."),
    ).toBeVisible();
    await page.goto("/#/invoices");
    await expect(
      page.getByText("Rechnung zu Importiertes Angebot mit falschem Rabatt"),
    ).toBeVisible();
    await expect(page.locator("section").getByText("1.190,00 €")).toBeVisible();
    await expect(page.getByText("Zahlungsziel: 14 Tage.")).toBeVisible();
  });

  test("fits the mobile viewport without hiding the primary flow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Anmelden" }).click();

    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Seitenleiste umschalten" }).click();
    const projectsLink = page.getByRole("link", { name: "Projekte" });
    await expect(projectsLink).toBeVisible();
    await projectsLink.click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Projekte" }),
    ).toBeVisible();
    await expect(projectsLink).not.toBeVisible();
  });

  test("keeps core layouts usable on desktop and tablet widths", async ({
    page,
  }) => {
    const viewports = [
      { width: 1366, height: 768, label: "Desktop klein" },
      { width: 1920, height: 1080, label: "Desktop groß" },
      { width: 768, height: 1024, label: "Tablet" },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto("/#/login", { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "Anmelden" }).click();

      await expect(
        page.getByRole("heading", { name: "Dashboard" }),
      ).toBeVisible();
      await page.goto("/#/projects");
      await expect(
        page.getByRole("heading", { level: 1, name: "Projekte" }),
      ).toBeVisible();
      await expect(page.getByLabel("Projektname eingeben")).toBeVisible();
      await expect(page.getByLabel("Projekte filtern")).toBeVisible();
      await page.goto("/#/settings");
      await expect(
        page.getByRole("button", { name: "Daten sichern" }),
        viewport.label,
      ).toBeVisible();
      const settingsLayoutIssues = await page.evaluate(
        (actionNames) => {
          const overflowingActions = Array.from(
            document.querySelectorAll("button"),
          )
            .filter((button) => actionNames.includes(button.innerText))
            .filter(
              (button) =>
                button.scrollWidth > button.clientWidth + 1 ||
                button.getBoundingClientRect().right >
                  document.documentElement.clientWidth,
            )
            .map((button) => button.innerText);

          return {
            horizontalPageOverflow:
              document.documentElement.scrollWidth >
              document.documentElement.clientWidth,
            overflowingActions,
          };
        },
        [
          "Daten sichern",
          "Sicherung einspielen",
          "Supportbericht herunterladen",
          "Beispieldaten zurücksetzen",
        ],
      );
      expect(settingsLayoutIssues, viewport.label).toEqual({
        horizontalPageOverflow: false,
        overflowingActions: [],
      });

      await page.evaluate(() => {
        localStorage.removeItem("bauplan_offline_user");
        localStorage.removeItem("bauplan_beta_user");
      });
    }
  });
});
