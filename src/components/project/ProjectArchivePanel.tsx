import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { calculationArchiveProject, calculationProjectSections, projectArchiveFileExtensions, workbookArchiveSection,
  type CalculationArchiveProject, type CalculationProjectSection } from '@/domain/quoteCalculationArchive';
import { useCalculationArchive } from '@/hooks/useCalculationArchive';
import { addProjectArchiveFile, authorizeCalculationArchive, downloadProjectArchiveFile, listProjectArchiveFiles,
  type ProjectArchiveListing } from '@/services/quoteCalculationArchive';
import { quotesApi } from '@/services/api/quotes.api';

const acceptedFiles = projectArchiveFileExtensions.map(extension => `.${extension}`).join(',');

function fileError(error: unknown) {
  const reason = error instanceof Error ? error.message : '';
  if (reason === 'archive_permission_required') return 'Bitte den Zugriff auf den ausgewählten Ordner erlauben.';
  if (reason === 'archive_parent_required') return 'Wähle den Stammordner über den Jahresordnern.';
  if (reason === 'archive_project_ambiguous') return 'Mehrere Projektmappen haben dieselbe Angebotsnummer. Bitte prüfe die Ordner im Jahresarchiv.';
  if (reason === 'archive_file_exists') return 'In diesem Unterordner gibt es bereits eine Datei mit diesem Namen.';
  if (reason === 'archive_file_type') return 'Dateiname oder Dateityp wird für diese Ablage nicht unterstützt.';
  if (reason === 'payload_too_large') return 'Bitte eine Datei mit Inhalt und höchstens 20 MB auswählen.';
  if ((error instanceof DOMException && error.name === 'NotFoundError') || reason === 'archive_document_missing') return 'Die Datei wurde im ausgewählten Unterordner nicht gefunden.';
  return 'Der Zugriff auf die Projektmappe ist fehlgeschlagen. Prüfe bitte den Ordner und lade die Dateiliste erneut.';
}

export function ProjectArchivePanel({ organizationId, userId, projectId, quoteId }: {
  organizationId: string; userId: string; projectId: string; quoteId: string;
}) {
  const archive = useCalculationArchive(organizationId, userId);
  const { destination } = archive;
  const supported = archive.supported && (!window.desktop?.isDesktop || Boolean(window.desktop.projectArchiveFiles));
  const [reference, setReference] = useState<CalculationArchiveProject | 'invalid' | null>(null);
  const [section, setSection] = useState<CalculationProjectSection>(workbookArchiveSection);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ section: CalculationProjectSection; data: ProjectArchiveListing }> | null>(null);
  const [searchError, setSearchError] = useState('');
  const [listing, setListing] = useState<{ section: CalculationProjectSection; data: ProjectArchiveListing } | null>(null);
  const [listError, setListError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setReference(null);
    if (!supported) return;
    const request = new AbortController();
    void quotesApi.getById(quoteId, { signal: request.signal }).then(quote => {
      if (request.signal.aborted) return;
      if (quote.id !== quoteId || quote.linkedProjectId !== projectId || quote.status !== 'accepted') throw new Error('archive_project_mismatch');
      setReference(calculationArchiveProject(quote));
    }).catch(() => { if (!request.signal.aborted) setReference('invalid'); });
    return () => { request.abort(); active.current?.abort(); };
  }, [organizationId, userId, projectId, quoteId, supported]);

  useEffect(() => {
    setListing(null); setListError('');
    if (!destination || !reference || reference === 'invalid') return;
    const request = new AbortController();
    void listProjectArchiveFiles(destination, reference, section, request.signal).then(data => {
      if (!request.signal.aborted) setListing({ section, data });
    }, error => { if (!request.signal.aborted) setListError(fileError(error)); });
    return () => request.abort();
  }, [destination, reference, section, refresh]);

  useEffect(() => {
    setSearchResults(null); setSearchError('');
    if (!search.trim() || !destination || !reference || reference === 'invalid') return;
    const request = new AbortController();
    void Promise.all(calculationProjectSections.map(async folder => ({
      section: folder, data: await listProjectArchiveFiles(destination, reference, folder, request.signal),
    }))).then(results => { if (!request.signal.aborted) setSearchResults(results); }, error => {
      if (!request.signal.aborted) setSearchError(fileError(error));
    });
    return () => request.abort();
  }, [destination, reference, search.trim() !== '', refresh]);

  async function act(action: 'refresh' | 'add' | 'download', filename?: string, fileSection: CalculationProjectSection = section) {
    if (!destination || !reference || reference === 'invalid' || active.current) return;
    const request = new AbortController();
    active.current = request;
    setActionError(''); setNotice(''); setBusy(true);
    try {
      await authorizeCalculationArchive(destination);
      if (request.signal.aborted) return;
      if (action === 'add' && selectedFile) {
        await addProjectArchiveFile(destination, reference, section, selectedFile, request.signal);
        if (request.signal.aborted) return;
        setNotice(`${selectedFile.name} wurde in ${section} abgelegt.`);
        setSelectedFile(undefined);
      } else if (action === 'download' && filename) {
        await downloadProjectArchiveFile(destination, reference, fileSection, filename, request.signal);
      }
      if (!request.signal.aborted && action !== 'download') setRefresh(current => current + 1);
    } catch (error) {
      if (!request.signal.aborted) setActionError(fileError(error));
    } finally {
      if (active.current === request) active.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  const current = listing?.section === section ? listing.data : null;
  const query = search.trim().toLocaleLowerCase('de-DE');
  const matches = searchResults?.flatMap(({ section: folder, data }) => data.files
    .filter(name => name.toLocaleLowerCase('de-DE').includes(query)).map(name => ({ name, section: folder })));
  return <section aria-label="Projektmappe" className="min-w-0 space-y-3 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]">
    <h3 className="font-semibold">Projektmappe</h3>
    {!supported ? <p className="text-muted-foreground">Die Ordneransicht steht in der Desktop-App und in Browsern mit Ordnerfreigabe zur Verfügung.</p>
      : reference === 'invalid' ? <p role="alert">Das Ausgangsangebot ist für dieses Bauvorhaben nicht verfügbar.</p>
      : !reference ? <p role="status">Angebotsbezug wird geprüft …</p>
      : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground">{destination ? `Ablageordner · ${destination.name}` : 'Wähle den Stammordner über den Jahresordnern.'}</p>
          <Button type="button" size="sm" variant="outline" disabled={busy || archive.pending} onClick={() => {
            setNotice(''); setActionError(''); setSelectedFile(undefined); void archive.choose();
          }}>{destination ? 'Ordner wechseln' : 'Ablageordner wählen'}</Button>
        </div>
        {archive.feedback?.error && <p role="alert">{archive.feedback.text}</p>}
        {destination && <>
          {current?.location && <p>{current.location.yearFolder} / {current.location.letter} / {current.location.project}</p>}
          {current && !current.location && <p className="text-muted-foreground">Die Projektmappe wird beim Ablegen der ersten Datei angelegt.</p>}
          <label className="block space-y-1">Dateien in der Projektmappe suchen
            <Input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Dateiname" />
          </label>
          {query && (searchError ? <p role="alert">{searchError}</p> : !matches ? <p role="status">Projektmappe wird durchsucht …</p>
            : <div className="space-y-2"><p role="status">{matches.length} {matches.length === 1 ? 'Datei gefunden' : 'Dateien gefunden'}</p>
              <ul className="max-h-64 space-y-1 overflow-auto">{matches.map(file => <li key={`${file.section}/${file.name}`} className="flex flex-wrap items-center justify-between gap-1 rounded border px-2 py-1">
                <span className="min-w-0">{file.name}<span className="block text-xs text-muted-foreground">{file.section}</span></span>
                <Button type="button" size="sm" variant="ghost" aria-label={`${file.name} aus ${file.section} herunterladen`} disabled={busy || archive.pending}
                  onClick={() => void act('download', file.name, file.section)}>Herunterladen</Button>
              </li>)}</ul>
              {searchResults?.some(result => result.data.truncated) && <p className="text-muted-foreground">Einige Unterordner enthalten mehr als 200 Dateien. Die Suche berücksichtigt jeweils die angezeigten Dateien.</p>}
            </div>)}
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 basis-52 space-y-1">
              <span className="block">Unterordner</span>
              <select value={section} disabled={busy || archive.pending} className="h-10 w-full min-w-0 rounded-md border bg-background px-2"
                onChange={event => {
                  setSection(event.target.value as CalculationProjectSection);
                  setSelectedFile(undefined); setActionError(''); setNotice('');
                }}>
                {calculationProjectSections.map(name => <option key={name}>{name}</option>)}
              </select>
            </label>
            <Button type="button" size="sm" variant="outline" disabled={busy || archive.pending} onClick={() => void act('refresh')}>
              {listError ? 'Ordnerzugriff prüfen' : 'Dateiliste aktualisieren'}
            </Button>
          </div>
          {!query && (listError ? <p role="alert">{listError}</p> : !current ? <p role="status">Dateien werden geladen …</p>
            : current.files.length > 0 ? <ul className="max-h-64 space-y-1 overflow-auto">
              {current.files.map(name => <li key={name} className="flex flex-wrap items-center justify-between gap-1 rounded border px-2 py-1">
                <span className="min-w-0">{name}</span>
                <Button type="button" size="sm" variant="ghost" aria-label={`${name} herunterladen`} disabled={busy || archive.pending}
                  onClick={() => void act('download', name)}>Herunterladen</Button>
              </li>)}
            </ul> : <p className="text-muted-foreground">In diesem Unterordner sind noch keine Dateien der unterstützten Typen.</p>)}
          {!query && current?.truncated && <p className="text-muted-foreground">Die Liste zeigt die ersten 200 Dateien. Den vollständigen Inhalt findest du im Ablageordner.</p>}
          <div className="space-y-2 border-t pt-2">
            <p>Datei für {section}</p>
            <Input ref={fileInput} type="file" accept={acceptedFiles} aria-label={`Datei für ${section}`} className="sr-only" tabIndex={-1}
              disabled={busy || archive.pending}
              onChange={event => { setSelectedFile(event.target.files?.[0]); setActionError(''); setNotice(''); event.target.value = ''; }} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" disabled={busy || archive.pending} onClick={() => fileInput.current?.click()}>Datei auswählen</Button>
              <Button type="button" size="sm" disabled={!selectedFile || busy || archive.pending} onClick={() => void act('add')}>Datei ablegen</Button>
            </div>
          </div>
          {selectedFile && <p>Datei ausgewählt · {selectedFile.name}</p>}
          {notice && <p role="status">{notice}</p>}
          {actionError && <p role="alert" className="text-destructive">{actionError}</p>}
        </>}
      </>}
  </section>;
}
