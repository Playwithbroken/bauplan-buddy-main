import { dialogDraftKey } from '@/domain/dialogDraftFields';
import { annualFolderPattern, archiveTenderFilename, buildArchivedCalculationWorkbook, calculationArchiveLocation,
  calculationProjectSections, isProjectArchiveFileName, MAX_PROJECT_ARCHIVE_FILE_BYTES, PROJECT_ARCHIVE_LIST_LIMIT,
  tenderArchiveSection, workbookArchiveSection, type CalculationArchiveFile, type CalculationArchiveLocation, type CalculationArchiveProject,
  type CalculationProjectSection } from '@/domain/quoteCalculationArchive';
import { quotesApi } from '@/services/api/quotes.api';

type ArchiveHandle = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
};
type BrowserWithDirectoryPicker = Window & { showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<ArchiveHandle> };
export type ArchiveDestination = { kind: 'desktop'; id: string; name: string } | { kind: 'browser'; name: string; handle: ArchiveHandle };
type ArchivePackage = { location: CalculationArchiveLocation; files: CalculationArchiveFile[] };
type ProjectLocation = Pick<CalculationArchiveProject, 'yearFolder' | 'letter' | 'project'>;
export type ProjectArchiveListing = { location: ProjectLocation | null; files: string[]; truncated: boolean };
const picker = window as BrowserWithDirectoryPicker;
const options = { mode: 'readwrite' } as const;
const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
function assertArchiveActive(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Archive stopped', 'AbortError');
}

export const supportsArchiveFolder = () => window.desktop?.isDesktop
  ? Boolean(window.desktop.chooseCalculationArchive) : typeof picker.showDirectoryPicker === 'function';

function folderStore<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('bauplan-calculation-archive', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('folders');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('archive_configuration_blocked'));
    request.onsuccess = () => {
      const db = request.result;
      try {
        const transaction = db.transaction('folders', mode);
        const result = operation(transaction.objectStore('folders'));
        transaction.oncomplete = () => { db.close(); resolve(result.result); };
        transaction.onabort = transaction.onerror = () => { db.close(); reject(transaction.error); };
      } catch (error) { db.close(); reject(error); }
    };
  });
}

export function archiveAccountKey(organizationId?: string, userId?: string) {
  return dialogDraftKey(organizationId, userId, 'calculation-archive');
}

export async function readCalculationArchiveDestination(accountKey: string): Promise<ArchiveDestination | null> {
  if (window.desktop?.isDesktop) {
    const saved = JSON.parse(localStorage.getItem(accountKey) ?? 'null');
    return typeof saved?.id === 'string' && typeof saved.name === 'string' ? { kind: 'desktop', id: saved.id, name: saved.name } : null;
  }
  if (!supportsArchiveFolder()) return null;
  const handle = await folderStore<ArchiveHandle | undefined>('readonly', store => store.get(accountKey));
  return handle?.kind === 'directory' ? { kind: 'browser', handle, name: handle.name } : null;
}

export async function chooseCalculationArchiveDestination(accountKey: string): Promise<ArchiveDestination | null> {
  if (window.desktop?.isDesktop) {
    const result = await window.desktop.chooseCalculationArchive?.();
    if (result?.canceled) return null;
    if (!result?.folder) throw new Error(result?.reason ?? 'archive_directory_invalid');
    const { id, name } = result.folder;
    localStorage.setItem(accountKey, JSON.stringify({ id, name }));
    return { kind: 'desktop', id, name };
  }
  if (!picker.showDirectoryPicker) throw new Error('archive_picker_unavailable');
  const handle = await picker.showDirectoryPicker(options);
  await folderStore('readwrite', store => store.put(handle, accountKey));
  return { kind: 'browser', handle, name: handle.name };
}

export async function removeCalculationArchiveDestination(accountKey: string) {
  if (window.desktop?.isDesktop) localStorage.removeItem(accountKey);
  else await folderStore('readwrite', store => store.delete(accountKey));
}

export async function authorizeCalculationArchive(destination: ArchiveDestination) {
  if (destination.kind === 'browser' && await destination.handle.requestPermission(options) !== 'granted') throw new Error('archive_permission_required');
}

export async function prepareCalculationArchive(organizationId: string, quoteId: string, signal?: AbortSignal): Promise<ArchivePackage> {
  const [quote, evidence] = await Promise.all([quotesApi.getById(quoteId, { signal }), quotesApi.getPurchaseCostSources(organizationId, quoteId, { signal })]);
  assertArchiveActive(signal);
  if (quote.id !== quoteId) throw new Error('archive_quote_invalid');
  const location = calculationArchiveLocation(quote);
  const workbook = await buildArchivedCalculationWorkbook(quote, evidence);
  const originals = new Map(quote.positions.flatMap(position => position.tenderOriginal ? [[position.tenderOriginal.id, position.tenderOriginal]] as const : []));
  const files: CalculationArchiveFile[] = [];
  for (const original of originals.values()) {
    assertArchiveActive(signal);
    const filename = archiveTenderFilename(original.fileName, original.sha256);
    if (!filename) throw new Error('archive_original_unsupported');
    const file = await quotesApi.downloadTenderOriginal(quoteId, original, { signal });
    files.push({ filename, section: tenderArchiveSection, bytes: await file.arrayBuffer() });
  }
  files.push({ filename: location.filename, section: workbookArchiveSection, bytes: workbook });
  return { location, files };
}

function encodeBytes(bytes: ArrayBuffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onabort = reader.onerror = () => reject(new Error('archive_write_failed'));
    reader.readAsDataURL(new Blob([bytes]));
  });
}

const missingEntry = (error: unknown) => error instanceof DOMException && error.name === 'NotFoundError';
async function getDirectory(parent: FileSystemDirectoryHandle, name: string) {
  try { return await parent.getDirectoryHandle(name); }
  catch (error) { if (missingEntry(error)) return null; throw error; }
}

type DirectoryWithValues = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> };
async function findBrowserProject(year: FileSystemDirectoryHandle, location: ProjectLocation, signal?: AbortSignal) {
  const bucket = await getDirectory(year, location.letter);
  const exact = bucket && await getDirectory(bucket, location.project);
  if (exact) return { folder: exact, location };
  const suffix = location.project.slice(location.project.lastIndexOf(' – ANG'));
  let match: { folder: FileSystemDirectoryHandle; location: ProjectLocation } | null = null;
  for (const letter of [...letters, '0-9']) {
    assertArchiveActive(signal);
    const candidate = await getDirectory(year, letter);
    if (!candidate) continue;
    for await (const entry of (candidate as DirectoryWithValues).values()) {
      assertArchiveActive(signal);
      if (entry.kind !== 'directory' || !entry.name.endsWith(suffix)) continue;
      if (match) throw new Error('archive_project_ambiguous');
      match = { folder: entry as FileSystemDirectoryHandle, location: { ...location, letter, project: entry.name } };
    }
  }
  return match;
}

async function browserProject(destination: Extract<ArchiveDestination, { kind: 'browser' }>, location: ProjectLocation, create: boolean, signal?: AbortSignal) {
  if (await destination.handle.queryPermission(options) !== 'granted') throw new Error('archive_permission_required');
  assertArchiveActive(signal);
  const isAnnual = annualFolderPattern.test(destination.name);
  if (isAnnual && destination.name !== location.yearFolder) throw new Error('archive_parent_required');
  const year = isAnnual ? destination.handle : create ? await destination.handle.getDirectoryHandle(location.yearFolder, { create: true }) :
    await getDirectory(destination.handle, location.yearFolder);
  if (!year) return null;
  const match = await findBrowserProject(year, location, signal);
  if (!create) return match;
  assertArchiveActive(signal);
  for (const name of letters) await year.getDirectoryHandle(name, { create: true });
  const bucket = await year.getDirectoryHandle(location.letter, { create: true });
  const folder = match?.folder ?? await bucket.getDirectoryHandle(location.project, { create: true });
  for (const section of calculationProjectSections) await folder.getDirectoryHandle(section, { create: true });
  return match ?? { folder, location };
}

async function writeBrowserArchiveFile(section: FileSystemDirectoryHandle, filename: string, bytes: ArrayBuffer, allowExisting: boolean, signal?: AbortSignal) {
  async function write() {
    assertArchiveActive(signal);
    const existing = await section.getFileHandle(filename).catch(error => { if (missingEntry(error)) return null; throw error; });
    if (existing) {
      if (allowExisting) {
        const stored = await existing.getFile();
        const incoming = new Uint8Array(bytes);
        if (stored.size === incoming.length && new Uint8Array(await stored.arrayBuffer()).every((value, index) => value === incoming[index])) return;
      }
      throw new Error('archive_file_exists');
    }
    assertArchiveActive(signal);
    const target = await section.getFileHandle(filename, { create: true });
    const writer = await target.createWritable();
    try { assertArchiveActive(signal); await writer.write(bytes); await writer.close(); }
    catch (error) { await writer.abort().catch(() => undefined); throw error; }
  }
  // Serialize competing writes from this app's tabs before checking for an existing file.
  return navigator.locks ? navigator.locks.request(`bauplan-archive:${section.name}:${filename}`, write) : write();
}

export async function saveCalculationArchive(destination: ArchiveDestination, archive: ArchivePackage, signal?: AbortSignal) {
  const { location, files } = archive;
  const { yearFolder, letter, project, filename } = location;
  const annualDestination = annualFolderPattern.test(destination.name);
  if (annualDestination && destination.name !== yearFolder) throw new Error('archive_parent_required');
  if (destination.kind === 'desktop') {
    const encoded = await Promise.all(files.map(async file => ({ filename: file.filename, dataBase64: await encodeBytes(file.bytes) })));
    assertArchiveActive(signal);
    const result = await window.desktop?.writeCalculationArchive?.({ id: destination.id, yearFolder, letter, project, files: encoded });
    if (!result?.ok) throw new Error(result?.reason ?? 'archive_write_failed');
    return { path: `${yearFolder} / ${result.letter ?? letter} / ${result.project ?? project} / ${workbookArchiveSection} / ${filename}`, desktopPath: result.path };
  }
  const target = await browserProject(destination, location, true, signal);
  if (!target) throw new Error('archive_project_failed');
  for (const file of files) {
    assertArchiveActive(signal);
    const section = await target.folder.getDirectoryHandle(file.section);
    await writeBrowserArchiveFile(section, file.filename, file.bytes, file.section === tenderArchiveSection, signal);
  }
  return { path: `${yearFolder} / ${target.location.letter} / ${target.location.project} / ${workbookArchiveSection} / ${filename}` };
}

type DesktopArchiveAction = { action: 'list' } | { action: 'read'; filename: string } | { action: 'add'; filename: string; dataBase64: string };
async function desktopProjectFiles(destination: Extract<ArchiveDestination, { kind: 'desktop' }>, project: CalculationArchiveProject,
  section: CalculationProjectSection, action: DesktopArchiveAction, signal?: AbortSignal) {
  assertArchiveActive(signal);
  const { yearFolder, letter, project: folder } = project;
  const result = await window.desktop?.projectArchiveFiles?.({ id: destination.id, yearFolder, letter, project: folder, section, ...action });
  assertArchiveActive(signal);
  if (!result?.ok) throw new Error(result?.reason ?? 'archive_project_failed');
  return result;
}

export async function listProjectArchiveFiles(destination: ArchiveDestination, project: CalculationArchiveProject,
  section: CalculationProjectSection, signal?: AbortSignal): Promise<ProjectArchiveListing> {
  if (destination.kind === 'desktop') {
    const result = await desktopProjectFiles(destination, project, section, { action: 'list' }, signal);
    if (!Array.isArray(result.files) || result.files.some(name => !isProjectArchiveFileName(name))) throw new Error('archive_project_failed');
    return { location: result.location ?? null, files: result.files, truncated: result.truncated === true };
  }
  const target = await browserProject(destination, project, false, signal);
  const directory = target && await getDirectory(target.folder, section);
  const names: string[] = [];
  if (directory) for await (const entry of (directory as DirectoryWithValues).values()) {
    assertArchiveActive(signal);
    if (entry.kind === 'file' && isProjectArchiveFileName(entry.name)) names.push(entry.name);
  }
  names.sort((left, right) => left.localeCompare(right, 'de', { numeric: true }));
  return { location: target?.location ?? null, files: names.slice(0, PROJECT_ARCHIVE_LIST_LIMIT), truncated: names.length > PROJECT_ARCHIVE_LIST_LIMIT };
}

export async function addProjectArchiveFile(destination: ArchiveDestination, project: CalculationArchiveProject,
  section: CalculationProjectSection, file: File, signal?: AbortSignal) {
  if (!isProjectArchiveFileName(file.name)) throw new Error('archive_file_type');
  if (file.size === 0 || file.size > MAX_PROJECT_ARCHIVE_FILE_BYTES) throw new Error('payload_too_large');
  const bytes = await file.arrayBuffer();
  assertArchiveActive(signal);
  if (destination.kind === 'desktop') {
    const dataBase64 = await encodeBytes(bytes);
    await desktopProjectFiles(destination, project, section, { action: 'add', filename: file.name, dataBase64 }, signal);
    return;
  }
  const target = await browserProject(destination, project, true, signal);
  if (!target) throw new Error('archive_project_failed');
  await writeBrowserArchiveFile(await target.folder.getDirectoryHandle(section), file.name, bytes, false, signal);
}

export async function downloadProjectArchiveFile(destination: ArchiveDestination, project: CalculationArchiveProject,
  section: CalculationProjectSection, filename: string, signal?: AbortSignal) {
  if (!isProjectArchiveFileName(filename)) throw new Error('archive_file_type');
  let contents: Blob;
  if (destination.kind === 'desktop') {
    const result = await desktopProjectFiles(destination, project, section, { action: 'read', filename }, signal);
    if (typeof result.dataBase64 !== 'string') throw new Error('archive_document_missing');
    contents = new Blob([Uint8Array.from(atob(result.dataBase64), character => character.charCodeAt(0))]);
  } else {
    const target = await browserProject(destination, project, false, signal);
    const directory = target && await getDirectory(target.folder, section);
    if (!directory) throw new Error('archive_document_missing');
    contents = await (await directory.getFileHandle(filename)).getFile();
    if (contents.size > MAX_PROJECT_ARCHIVE_FILE_BYTES) throw new Error('payload_too_large');
  }
  assertArchiveActive(signal);
  downloadArchiveBlob(contents, filename);
}

export async function downloadCalculationArchive(archive: ArchivePackage, signal?: AbortSignal) {
  const { zipSync } = await import('fflate');
  assertArchiveActive(signal);
  const { yearFolder, letter, project } = archive.location;
  const root = `${yearFolder}/${letter}/${project}`;
  const directories = [...letters.filter(name => name !== letter).map(name => `${yearFolder}/${name}/`),
    ...calculationProjectSections.map(section => `${root}/${section}/`)];
  const contents = Object.fromEntries([...directories.map(name => [name, new Uint8Array()] as const),
    ...archive.files.map(file => [`${root}/${file.section}/${file.filename}`, new Uint8Array(file.bytes)] as const)]);
  const zipped = zipSync(contents, { level: 0 });
  downloadArchiveBlob(new Blob([zipped.slice().buffer as ArrayBuffer], { type: 'application/zip' }), `${project}.zip`);
}

function downloadArchiveBlob(contents: Blob, filename: string) {
  const url = URL.createObjectURL(contents);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function calculationArchiveError(error: unknown) {
  const reason = error instanceof Error ? error.message : '';
  if (reason === 'archive_parent_required') return 'Wähle den gemeinsamen Stammordner über den Jahresordnern.';
  if (reason === 'archive_permission_required') return 'Bitte den Zugriff auf den Ablageordner erneut erlauben.';
  if (reason === 'archive_without_calculation') return 'Für dieses Angebot sind keine internen Kalkulationswerte gespeichert.';
  if (reason === 'archive_project_ambiguous') return 'Im Jahresordner gibt es mehrere Projektmappen mit derselben Angebotsnummer.';
  if (reason === 'archive_file_exists') return 'Im Ziel liegt bereits eine Datei mit gleichem Namen. Vorhandene Dateien bleiben erhalten.';
  if (error instanceof DOMException && error.name === 'AbortError') return '';
  return 'Die Kalkulation konnte nicht abgelegt werden. Prüfe den Ordnerzugriff und versuche es erneut oder lade die Ordnerstruktur herunter.';
}
