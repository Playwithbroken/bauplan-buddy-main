import * as React from "react";
import {
  Search,
  FileText,
  Users,
  FolderOpen,
  Receipt,
  Calendar,
  X,
  Settings,
  LayoutDashboard,
  FileCheck,
  Building2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { Label } from '@/components/ui/label';
import { SidebarGroup, SidebarGroupContent, SidebarInput } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import type { SidebarSearchCategory } from '@/services/api/sidebarSearch.api';

type SearchFormProps = React.ComponentProps<"form"> & {
  placeholder?: string;
  label?: string;
  inputId?: string;
  allowedUrls?: string[];
  onNavigate?: () => void;
  centralIdentity?: string;
};

type SearchResult = {
  id: string;
  title: string;
  description: string;
  url: string;
  icon: React.ElementType;
  keywords: string;
};

const categoryIconMap: Record<SidebarSearchCategory, React.ElementType> = {
  invoice: Receipt,
  order_confirmation: FileCheck,
  project: FolderOpen,
  quote: FileText,
  document: FileText,
  customer: Users,
  supplier: Building2,
};

// Navigation suggestions only: no demonstration customers or invoices are mixed
// into the current company's results.
const searchablePages: SearchResult[] = [
  { id: 'dashboard', title: 'Dashboard', description: 'Übersicht und Kennzahlen', url: '/dashboard', icon: LayoutDashboard, keywords: 'Start Übersicht Analyse Monatszahlen Jahreszahlen BWA' },
  { id: 'projects', title: 'Projekte', description: 'Bauprojekte und Planung', url: '/projects', icon: FolderOpen, keywords: 'Bauvorhaben Baustelle Aufgaben Gantt Zeitplan Zeichnung' },
  { id: 'quotes', title: 'Angebote', description: 'Angebote und Kalkulation', url: '/quotes', icon: FileText, keywords: 'Kalkulieren Preise Kostenvoranschlag LV erstellen schreiben' },
  { id: 'invoices', title: 'Rechnungen', description: 'Rechnungen und Zahlungen', url: '/invoices', icon: Receipt, keywords: 'Ausgangsrechnung Auftragsbestätigung Storno Rückzahlung Bankimport Arbeitszettel erstellen schreiben' },
  { id: 'customers', title: 'Kunden', description: 'Kundendaten und Kontakte', url: '/customers', icon: Users, keywords: 'Adressen Ansprechpartner Firmen' },
  { id: 'operations', title: 'Einkauf & Lieferungen', description: 'Bestellungen und Eingangsrechnungen', url: '/operations', icon: Receipt, keywords: 'Lieferanten Wareneingang Material Lieferschein' },
  { id: 'calendar', title: 'Kalender', description: 'Termine planen und ansehen', url: '/calendar', icon: Calendar, keywords: 'Termin Datum Woche Monat Wochenplan' },
  { id: 'documents', title: 'Dokumente', description: 'Dateien und Belege', url: '/documents', icon: FileText, keywords: 'PDF Unterlagen Zeichnung STEP' },
  { id: 'settings', title: 'Einstellungen', description: 'App und Firmenprofil', url: '/settings', icon: Settings, keywords: 'Logo Adresse Briefpapier Darstellung' },
  { id: 'team', title: 'Team & Benutzer', description: 'Mitarbeiter und Zugänge', url: '/team', icon: Users, keywords: 'Personal Rollen Rechte Einladungen' },
];

const normalize = (value: string) =>
  value.toLocaleLowerCase('de-DE').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');

export function SearchForm({
  placeholder = 'Suchen',
  label = 'Suchen',
  inputId,
  allowedUrls,
  onNavigate,
  centralIdentity,
  className,
  ...props
}: SearchFormProps) {
  const generatedId = React.useId();
  const resolvedId = inputId ?? generatedId;
  const listId = resolvedId + '-suggestions';
  const navigate = useNavigate();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = React.useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
    container: HTMLElement;
  } | null>(null);
  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [selected, setSelected] = React.useState(-1);
  const [centralSearch, setCentralSearch] = React.useState<{
    key: string;
    results: SearchResult[];
    failedCategories: string[];
    restrictedCategories: string[];
    localFolderStatus?: 'connected' | 'not_connected' | 'unsupported';
  } | null>(null);

  const trimmed = query.trim();
  const searchKey =
    centralIdentity && open && trimmed.length >= 2 && trimmed.length <= 100
      ? `${centralIdentity}\n${trimmed}`
      : null;

  React.useEffect(() => {
    if (!searchKey) {
      setCentralSearch(null);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setCentralSearch(null);
    const timer = window.setTimeout(() => {
      void import('@/services/api/sidebarSearch.api')
        .then(({ searchSidebarSuggestions }) =>
          searchSidebarSuggestions(trimmed, allowedUrls, controller.signal, centralIdentity),
        )
        .then(response => {
          if (!active || controller.signal.aborted) return;
          setCentralSearch({
            key: searchKey,
            failedCategories: response.failedCategories,
            restrictedCategories: response.restrictedCategories,
            localFolderStatus: response.localFolderStatus,
            results: response.items.map(item => ({
              id: item.id,
              title: item.title,
              description: item.description,
              url: item.url,
              icon: categoryIconMap[item.category] ?? FileText,
              keywords: '',
            })),
          });
        })
        .catch(() => {
          if (!active || controller.signal.aborted) return;
          setCentralSearch({
            key: searchKey,
            failedCategories: ['Zentrale Suche'],
            restrictedCategories: [],
            results: [],
          });
        });
    }, 250);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [searchKey, trimmed, allowedUrls, centralIdentity]);

  const results = React.useMemo(() => {
    const search = normalize(trimmed);
    const tokens = search.split(/\s+/).filter(Boolean);
    const pages = searchablePages
      .filter(page => (allowedUrls ? allowedUrls.includes(page.url) : page.id !== 'team'))
      .filter(page =>
        tokens.every(token =>
          normalize(page.title + ' ' + page.description + ' ' + page.keywords).includes(token),
        ),
      )
      .map((page, index) => ({
        page,
        index,
        score:
          search && normalize(page.title) === search
            ? 0
            : search && normalize(page.title).startsWith(search)
              ? 1
              : search && normalize(page.title).includes(search)
                ? 2
                : 3,
      }))
      .sort((a, b) => a.score - b.score || a.index - b.index)
      .slice(0, search ? 6 : 6)
      .map(row => row.page);

    return [
      ...(centralSearch?.key === searchKey ? centralSearch.results : []),
      ...pages,
    ];
  }, [trimmed, allowedUrls, centralSearch, searchKey]);

  const select = (result: SearchResult) => {
    setOpen(false);
    setQuery('');
    setSelected(-1);
    inputRef.current?.blur();
    navigate(result.url);
    onNavigate?.();
  };

  const keyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setSelected(-1);
      return;
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length) {
      event.preventDefault();
      setOpen(true);
      setSelected(index =>
        event.key === 'ArrowDown'
          ? (index + 1) % results.length
          : (index <= 0 ? results.length : index) - 1,
      );
      return;
    }
    if (open && results.length && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      setSelected(event.key === 'Home' ? 0 : results.length - 1);
      return;
    }
    if (event.key === 'Enter' && open && results.length) {
      event.preventDefault();
      select(results[selected >= 0 && selected < results.length ? selected : 0]);
    }
    if (event.key === 'Tab') setOpen(false);
  };

  React.useEffect(() => {
    if (open && selected >= 0) {
      document.getElementById(listId + '-' + selected)?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [open, selected, listId]);

  React.useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const box = anchor.getBoundingClientRect();
      // Keep mobile suggestions inside the open navigation sheet so they remain
      // part of its focus and pointer layer, while avoiding sidebar clipping.
      const container = anchor.closest<HTMLElement>('[role="dialog"]') ?? document.body;
      const offset =
        container === document.body
          ? { left: 0, top: 0, width: window.innerWidth }
          : container.getBoundingClientRect();
      const available = offset.width || window.innerWidth;
      const width = Math.min(352, Math.max(0, available - 16));
      const left = Math.max(offset.left + 8, Math.min(box.left, offset.left + available - width - 8));
      setPlacement({
        left: left - offset.left,
        top: box.bottom + 6 - offset.top,
        width,
        maxHeight: Math.max(80, Math.min(420, window.innerHeight - box.bottom - 14)),
        container,
      });
    };
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !anchorRef.current?.contains(event.target) &&
        !dropdownRef.current?.contains(event.target)
      ) {
        setOpen(false);
        setSelected(-1);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        event.target instanceof Node &&
        anchorRef.current?.contains(event.target)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setOpen(false);
        setSelected(-1);
      }
    };
    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  const isLoadingCentral = Boolean(searchKey && centralSearch?.key !== searchKey);
  const failedCategories =
    centralSearch?.key === searchKey ? centralSearch.failedCategories : [];
  const restrictedCategories =
    centralSearch?.key === searchKey ? centralSearch.restrictedCategories : [];

  return (
    <form
      {...props}
      className={cn('relative min-w-0', className)}
      role="search"
      aria-label="Navigation und Belege durchsuchen"
      onSubmit={event => event.preventDefault()}
    >
      <SidebarGroup className="py-0">
        <SidebarGroupContent>
          <div
            ref={anchorRef}
            data-sidebar-search
            className="flex min-w-0 items-center rounded-lg border bg-background pl-3 pr-1 shadow-none"
          >
            <Search
              data-search-icon
              aria-hidden="true"
              className="pointer-events-none size-4 shrink-0 text-muted-foreground"
            />
            <Label htmlFor={resolvedId} className="sr-only">
              {label}
            </Label>
            <SidebarInput
              ref={inputRef}
              id={resolvedId}
              role="combobox"
              aria-autocomplete="list"
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-activedescendant={
                open && selected >= 0 && results[selected] ? listId + '-' + selected : undefined
              }
              autoComplete="off"
              spellCheck={false}
              placeholder={placeholder}
              value={query}
              className="h-11 min-h-11 min-w-0 flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
              style={{ paddingInline: '0.5rem' }}
              onChange={event => {
                setQuery(event.target.value);
                setSelected(-1);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={keyDown}
            />
            {query ? (
              <button
                type="button"
                aria-label="Suche leeren"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{ padding: 0 }}
                onMouseDown={event => event.preventDefault()}
                onClick={() => {
                  setQuery('');
                  setSelected(-1);
                  setOpen(true);
                  inputRef.current?.focus();
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            ) : null}
          </div>
          {open && placement
            ? createPortal(
                <div
                  ref={dropdownRef}
                  data-search-suggestions
                  className="fixed z-[150] overflow-auto overscroll-contain rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
                  style={{
                    left: placement.left,
                    top: placement.top,
                    width: placement.width,
                    maxHeight: placement.maxHeight,
                    pointerEvents: 'auto',
                  }}
                >
                  <p className="px-3 py-2 text-xs font-medium text-muted-foreground">
                    {trimmed ? 'Suchvorschläge' : 'Vorschläge'}
                  </p>
                  <div id={listId} role="listbox" aria-label="Suchvorschläge">
                    {results.map((result, index) => {
                      const Icon = result.icon;
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected === index}
                          tabIndex={-1}
                          id={listId + '-' + index}
                          key={result.id}
                          data-search-option
                          className={cn(
                            'flex min-h-11 w-full items-start gap-3 rounded-md px-3 py-3 text-left transition-colors hover:bg-accent focus-visible:outline-none',
                            selected === index && 'bg-accent',
                          )}
                          onMouseDown={event => event.preventDefault()}
                          onMouseEnter={() => setSelected(index)}
                          onClick={() => select(result)}
                        >
                          <Icon
                            aria-hidden="true"
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          />
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-medium">
                              {result.title}
                            </span>
                            <span className="mt-0.5 block break-words text-xs text-muted-foreground">
                              {result.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {isLoadingCentral ? (
                    <p className="px-3 py-2 text-xs text-muted-foreground" role="status">
                      Firmendaten und Belege werden durchsucht …
                    </p>
                  ) : null}
                  {failedCategories.length > 0 ? (
                    <p className="px-3 py-2 text-xs text-destructive" role="status">
                      Nicht erreichbar: {failedCategories.join(', ')}.
                    </p>
                  ) : null}
                  {restrictedCategories.length > 0 ? (
                    <p className="px-3 py-2 text-xs text-muted-foreground" role="status">
                      Ohne Leserecht ausgeblendet: {restrictedCategories.join(', ')}.
                    </p>
                  ) : null}
                  {centralSearch?.key === searchKey && centralSearch.localFolderStatus === 'not_connected' ? (
                    <p className="px-3 py-2 text-xs text-muted-foreground" role="status">
                      Lokale Projektmappe nicht verbunden (lokale Ordnerdateien sind nicht Teil dieser Suche).
                    </p>
                  ) : null}
                  {!results.length && !isLoadingCentral && failedCategories.length === 0 ? (
                    <p className="px-3 py-4 text-sm" role="status">
                      {centralIdentity
                        ? 'Keine passenden Treffer gefunden. Versuchen Sie z. B. eine Belegnummer, ein Bauvorhaben oder „Einkauf“.'
                        : 'Keine passende Seite gefunden. Versuchen Sie z. B. „Projekte“ oder „Einkauf“.'}
                    </p>
                  ) : null}
                  {results.length ? (
                    <span role="status" className="sr-only">
                      {results.length} Suchvorschläge. Mit den Pfeiltasten auswählen und mit Enter öffnen.
                    </span>
                  ) : null}
                </div>,
                placement.container,
              )
            : null}
        </SidebarGroupContent>
      </SidebarGroup>
    </form>
  );
}
