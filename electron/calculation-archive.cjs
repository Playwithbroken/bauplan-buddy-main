const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { validateBase64Payload } = require('./security.cjs');

const tokenPattern = /^[a-f0-9-]{36}$/;
const annualFolder = /^Kalkulationen (\d{4})$/;
const projectFolder = /^[\p{L}\p{N} ._–-]{1,116} – ANG[\p{L}\p{N}._-]{1,45}$/u;
const workbookFile = /^Kalkulation-\d{8}-\d{9}-[a-f0-9]{8}\.xlsx$/;
const tenderFile = /^LV-[a-f0-9]{12}-[\p{L}\p{N} ._–-]{1,110}\.(?:pdf|x83|x84|d83|xml|xlsx|xls|csv|txt)$/u;
const letterFolders = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const projectSections = ['Auftrag bzw. Nachträge', 'Ausschreibung bzw. Anfrage', 'Dokumentationsunterlagen', 'Einkauf',
  'Fotodokumentation', 'Kalkulationen', 'Pläne Auftraggeber', 'Protokolle', 'Schriftverkehr', 'Statiken', 'Technische Zeichnungen'];
const projectExtensions = ['pdf', 'x83', 'x84', 'd83', 'xml', 'xlsx', 'xls', 'csv', 'txt', 'docx', 'odt',
  'eml', 'msg', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'step', 'stp', 'dxf', 'dwg', 'ifc', 'mp4'];
const maxProjectFileBytes = 20 * 1024 * 1024;
const projectListLimit = 200;
const samePath = (left, right) => path.relative(left, right) === '';
const validLetter = name => letterFolders.includes(name) || name === '0-9';
const sameFileIdentity = (left, right) => left.ino === right.ino && (!left.dev || !right.dev || left.dev === right.dev);

function isProjectArchiveFileName(name) {
  return typeof name === 'string' && name.length <= 180 && !/^[. ]|[. ]$|[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name) &&
    !/^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])\s*(?:\.|$)/i.test(name) &&
    name.includes('.') && projectExtensions.includes(path.extname(name).slice(1).toLowerCase());
}

function validLocation({ id, yearFolder, letter, project }) {
  return typeof id === 'string' && tokenPattern.test(id) && typeof yearFolder === 'string' && annualFolder.test(yearFolder) &&
    validLetter(letter) && typeof project === 'string' && projectFolder.test(project);
}

function createCalculationArchive(storePath) {
  let selectionQueue = Promise.resolve();
  async function readFolders() {
    try {
      const info = await fs.stat(storePath);
      if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error('archive_configuration_invalid');
      const saved = JSON.parse(await fs.readFile(storePath, 'utf8'));
      if (saved?.version !== 1 || !Array.isArray(saved.folders)) throw new Error('archive_configuration_invalid');
      return saved.folders.filter(folder => typeof folder?.id === 'string' && tokenPattern.test(folder.id) &&
        typeof folder.path === 'string' && path.isAbsolute(folder.path));
    } catch (error) {
      if (error?.code === 'ENOENT') return [];
      throw error;
    }
  }
  function remember(selectedPath) {
    const operation = selectionQueue.then(async () => {
      const root = await fs.realpath(selectedPath);
      if (!(await fs.stat(root)).isDirectory()) throw new Error('archive_directory_invalid');
      const folders = await readFolders();
      const existing = folders.find(folder => samePath(folder.path, root));
      if (existing) return { id: existing.id, name: path.basename(root) || root };
      const id = randomUUID();
      await fs.mkdir(path.dirname(storePath), { recursive: true });
      const temporary = `${storePath}.${id}.tmp`;
      await fs.writeFile(temporary, JSON.stringify({ version: 1, folders: [...folders, { id, path: root }] }), { flag: 'wx' });
      try { await fs.rename(temporary, storePath); }
      finally { await fs.rm(temporary, { force: true }).catch(() => undefined); }
      return { id, name: path.basename(root) || root };
    });
    selectionQueue = operation.catch(() => undefined);
    return operation;
  }

  async function verifyDirectory(directory) {
    const info = await fs.lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink() || !samePath(await fs.realpath(directory), directory)) throw new Error('archive_directory_invalid');
  }

  async function childDirectory(parent, segment) {
    await verifyDirectory(parent);
    const directory = path.join(parent, segment);
    try { await fs.mkdir(directory); }
    catch (error) { if (error?.code !== 'EEXIST') throw error; }
    await verifyDirectory(directory);
    return directory;
  }

  async function existingDirectory(directory) {
    try { await verifyDirectory(directory); return directory; }
    catch (error) { if (error?.code === 'ENOENT') return null; throw error; }
  }

  async function findProjectFolder(year, letter, name) {
    const bucket = await existingDirectory(path.join(year, letter));
    const exact = bucket && await existingDirectory(path.join(bucket, name));
    if (exact) return { folder: exact, letter, project: name };
    const suffix = name.slice(name.lastIndexOf(' – ANG'));
    let match;
    for (const nextLetter of [...letterFolders, '0-9']) {
      const directory = await existingDirectory(path.join(year, nextLetter));
      if (!directory) continue;
      for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
        if (!entry.isDirectory() || !projectFolder.test(entry.name) || !entry.name.endsWith(suffix)) continue;
        if (match) throw new Error('archive_project_ambiguous');
        const folder = await existingDirectory(path.join(directory, entry.name));
        if (folder) match = { folder, letter: nextLetter, project: entry.name };
      }
    }
    return match;
  }

  async function resolveProjectFolder({ id, yearFolder, letter, project }, create) {
    const grant = (await readFolders()).find(folder => folder.id === id);
    if (!grant) throw new Error('archive_folder_missing');
    await verifyDirectory(grant.path);
    const rootYear = annualFolder.test(path.basename(grant.path));
    if (rootYear && path.basename(grant.path) !== yearFolder) throw new Error('archive_parent_required');
    const year = rootYear ? grant.path : create ? await childDirectory(grant.path, yearFolder) : await existingDirectory(path.join(grant.path, yearFolder));
    if (!year) return null;
    const existing = await findProjectFolder(year, letter, project);
    if (!create) return existing ?? null;
    for (const name of letterFolders) await childDirectory(year, name);
    const folder = existing?.folder ?? await childDirectory(await childDirectory(year, letter), project);
    for (const section of projectSections) await childDirectory(folder, section);
    return existing ?? { folder, letter, project };
  }

  async function storeFile(target, bytes, allowExisting) {
    let file;
    try { file = await fs.open(target, 'wx'); }
    catch (error) {
      if (!allowExisting || error?.code !== 'EEXIST') throw error;
      const current = await fs.lstat(target);
      if (!current.isFile() || current.isSymbolicLink() || current.size !== bytes.length || !(await fs.readFile(target)).equals(bytes)) throw error;
      return;
    }
    try {
      await file.writeFile(bytes);
      await file.sync();
    } catch (error) {
      const owned = await file.stat({ bigint: true }).catch(() => null);
      await file.close();
      const current = await fs.lstat(target, { bigint: true }).catch(() => null);
      if (owned?.ino && current?.isFile() && sameFileIdentity(owned, current)) await fs.unlink(target).catch(() => undefined);
      throw error;
    }
    await file.close();
  }

  async function write(payload) {
    const { id, yearFolder, letter, project, files } = payload || {};
    if (!validLocation({ id, yearFolder, letter, project }) || !Array.isArray(files) || files.length < 1 || files.length > 101) {
      return { ok: false, reason: 'invalid_archive_path' };
    }
    const entries = [];
    let totalSize = 0;
    for (const [index, entry] of files.entries()) {
      const isWorkbook = index === files.length - 1;
      if (typeof entry?.filename !== 'string' || !(isWorkbook ? workbookFile : tenderFile).test(entry.filename)) {
        return { ok: false, reason: 'invalid_archive_path' };
      }
      const validation = validateBase64Payload(entry.dataBase64);
      if (!validation.ok) return { ok: false, reason: validation.reason };
      const bytes = Buffer.from(validation.dataBase64, 'base64');
      totalSize += bytes.length;
      if (totalSize > 15 * 1024 * 1024) return { ok: false, reason: 'payload_too_large' };
      if (isWorkbook && (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50)) return { ok: false, reason: 'invalid_workbook' };
      entries.push({ filename: entry.filename, bytes, isWorkbook });
    }
    try {
      const targetProject = await resolveProjectFolder({ id, yearFolder, letter, project }, true);
      let workbookPath;
      for (const entry of entries) {
        const directory = path.join(targetProject.folder, entry.isWorkbook ? 'Kalkulationen' : 'Ausschreibung bzw. Anfrage');
        await verifyDirectory(directory);
        const target = path.join(directory, entry.filename);
        await storeFile(target, entry.bytes, !entry.isWorkbook);
        if (entry.isWorkbook) workbookPath = target;
      }
      return { ok: true, path: workbookPath, letter: targetProject.letter, project: targetProject.project };
    } catch (error) {
      return failure(error, 'archive_write_failed');
    }
  }

  function failure(error, fallback) {
    const safeReasons = ['archive_folder_missing', 'archive_parent_required', 'archive_project_ambiguous', 'archive_document_missing', 'payload_too_large'];
    return { ok: false, reason: safeReasons.includes(error?.message) ? error.message : error?.code === 'EEXIST' ? 'archive_file_exists' : fallback };
  }

  async function projectFiles(payload) {
    const { action, section, filename, dataBase64 } = payload || {};
    if (!payload || !validLocation(payload) || !projectSections.includes(section) || !['list', 'read', 'add'].includes(action) ||
      (action !== 'list' && !isProjectArchiveFileName(filename))) return { ok: false, reason: 'invalid_archive_path' };
    const validation = action === 'add' ? validateBase64Payload(dataBase64, maxProjectFileBytes) : null;
    if (validation && !validation.ok) return validation;
    try {
      const target = await resolveProjectFolder(payload, action === 'add');
      const location = target ? { yearFolder: payload.yearFolder, letter: target.letter, project: target.project } : null;
      const directory = target && await existingDirectory(path.join(target.folder, section));
      if (action === 'list') {
        if (!directory) return { ok: true, location, files: [], truncated: false };
        const entries = (await fs.readdir(directory, { withFileTypes: true })).filter(file => file.isFile() && isProjectArchiveFileName(file.name));
        entries.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
        return { ok: true, location, files: entries.slice(0, projectListLimit).map(entry => entry.name), truncated: entries.length > projectListLimit };
      }
      if (!directory) throw new Error('archive_document_missing');
      const filePath = path.join(directory, filename);
      if (action === 'add') {
        await storeFile(filePath, Buffer.from(validation.dataBase64, 'base64'), false);
        return { ok: true };
      }
      const info = await fs.lstat(filePath, { bigint: true });
      if (!info.isFile() || info.isSymbolicLink() || !samePath(await fs.realpath(filePath), filePath)) throw new Error('archive_document_missing');
      if (info.size > maxProjectFileBytes) throw new Error('payload_too_large');
      const file = await fs.open(filePath, 'r');
      try {
        const current = await file.stat({ bigint: true });
        if (!current.isFile() || !sameFileIdentity(info, current)) throw new Error('archive_document_missing');
        if (current.size > maxProjectFileBytes) throw new Error('payload_too_large');
        const bytes = Buffer.alloc(Number(current.size));
        let offset = 0;
        while (offset < bytes.length) {
          const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
          if (!bytesRead) throw new Error('archive_document_missing');
          offset += bytesRead;
        }
        return { ok: true, dataBase64: bytes.toString('base64') };
      } finally { await file.close(); }
    } catch (error) {
      return failure(error, error?.code === 'ENOENT' ? 'archive_document_missing' : 'archive_project_failed');
    }
  }
  return { remember, write, projectFiles };
}

module.exports = { createCalculationArchive, projectSections, projectExtensions, isProjectArchiveFileName };
