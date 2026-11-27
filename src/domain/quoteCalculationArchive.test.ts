import * as XLSX from '@e965/xlsx';
import { calculateQuotePosition } from '../../backend/common/src/calculationRecipes';
import type { Quote } from '@/services/api/quotes.api';
import { archiveTenderFilename, buildArchivedCalculationWorkbook, calculationArchiveLocation, calculationProjectSections,
  isProjectArchiveFileName, projectArchiveFileExtensions, projectNameFromEmailSubject } from './quoteCalculationArchive';
import desktopArchive from '../../electron/calculation-archive.cjs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';

const quote: Quote = { id: 'quote-test', number: 'ANG-2027-001', customerId: 'customer-test', customerName: 'Musterkunde',
  projectName: 'Äußere Halle / Nord', amount: 300, status: 'draft', date: '2027-01-01', validUntil: '2027-01-31',
  createdAt: '2026-12-31T23:30:00Z', updatedAt: '2027-01-01T10:00:00Z',
  positions: [{ id: 'one', title: 'Geländer', description: 'Geländer mit Montage', quantity: 2, unit: 'm', unitPrice: 150, total: 300 }] };

it('organizes an archive by the offer year in Germany and by the project name', () => {
  expect(calculationArchiveLocation(quote, new Date('2027-02-01T01:02:03.456Z'), '12345678')).toEqual({
    yearFolder: 'Kalkulationen 2027', letter: 'A', project: 'Äußere Halle Nord – ANG-2027-001', filename: 'Kalkulation-20270201-010203456-12345678.xlsx',
  });
  expect(calculationProjectSections).toEqual(desktopArchive.projectSections);
  expect(projectArchiveFileExtensions).toEqual(desktopArchive.projectExtensions);
  for (const [filename, expected] of [['Lageplan.PDF', true], ['Geländer.step', true], ['Anfrage.eml', true], ['Anlage.exe', false],
    ['../Plan.pdf', false], ['NUL.pdf', false], ['Foto.jpg ', false]] as const) {
    expect(isProjectArchiveFileName(filename)).toBe(expected);
    expect(desktopArchive.isProjectArchiveFileName(filename)).toBe(expected);
  }
  expect(projectNameFromEmailSubject(' AW: WG: Bauvorhaben – Halle West ')).toBe('Halle West');
  expect(archiveTenderFilename('LV | Halle.PDF', 'c'.repeat(64))).toBe('LV-cccccccccccc-LV Halle.pdf');
  expect(archiveTenderFilename('Programm.exe', 'c'.repeat(64))).toBeNull();
});

it('writes only to the selected archive and preserves existing versions using the same grant after restart', async () => {
  const lab = await mkdtemp(join(tmpdir(), 'bauplan-archive-test-'));
  try {
    const selectedRoot = join(lab, 'Firma');
    await mkdir(selectedRoot);
    // The archive resolves folder grants to their canonical path; Windows can
    // report a different casing for a parent of the selected temporary folder.
    const root = await realpath(selectedRoot);
    const grants = join(lab, 'grants.json');
    const grant = await desktopArchive.createCalculationArchive(grants).remember(selectedRoot);
    const archive = desktopArchive.createCalculationArchive(grants);
    const location = calculationArchiveLocation(quote, new Date('2027-02-01T01:02:03.456Z'), '12345678');
    const tenderName = archiveTenderFilename('LV Beispiel.x83', 'd'.repeat(64))!;
    const tender = Buffer.from('<GAEB>Beispiel</GAEB>');
    const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Beispiel']]), 'Test');
    const xlsx = Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
    const payload = { id: grant.id, yearFolder: location.yearFolder, letter: location.letter, project: location.project,
      files: [{ filename: tenderName, dataBase64: tender.toString('base64') }, { filename: location.filename, dataBase64: xlsx.toString('base64') }] };
    const saved = await archive.write(payload);
    const projectPath = join(root, location.yearFolder, 'A', location.project);
    expect(await readdir(join(root, location.yearFolder))).toEqual([...('ABCDEFGHIJKLMNOPQRSTUVWXYZ')]);
    expect((await readdir(projectPath)).sort()).toEqual([...calculationProjectSections].sort());
    expect(saved).toMatchObject({ ok: true, path: join(projectPath, 'Kalkulationen', location.filename) });
    expect(await readFile(saved.path)).toEqual(xlsx);
    expect(await readFile(join(projectPath, 'Ausschreibung bzw. Anfrage', tenderName))).toEqual(tender);
    expect(await archive.write(payload)).toEqual({ ok: false, reason: 'archive_file_exists' });
    expect(await archive.write({ ...payload, letter: '..' })).toEqual({ ok: false, reason: 'invalid_archive_path' });
    const renamed = { id: grant.id, yearFolder: location.yearFolder, project: 'Neue Halle – ANG-2027-001', letter: 'N', section: 'Technische Zeichnungen' };
    const model = 'ISO-10303-21;\nEND-ISO-10303-21;';
    const modelFile = { filename: 'Geländer.step', dataBase64: Buffer.from(model).toString('base64') };
    expect(await archive.projectFiles({ ...renamed, action: 'list' })).toEqual({ ok: true,
      location: { yearFolder: location.yearFolder, project: location.project, letter: 'A' }, files: [], truncated: false });
    expect(await archive.projectFiles({ ...renamed, ...modelFile, action: 'add' })).toEqual({ ok: true });
    expect(await archive.projectFiles({ ...renamed, ...modelFile, action: 'add' })).toEqual({ ok: false, reason: 'archive_file_exists' });
    expect(await archive.projectFiles({ ...renamed, action: 'list' })).toMatchObject({ files: ['Geländer.step'] });
    expect(await archive.projectFiles({ ...renamed, action: 'read', filename: modelFile.filename })).toEqual({ ok: true, dataBase64: modelFile.dataBase64 });
    expect(await archive.projectFiles({ ...renamed, action: 'read', filename: modelFile.filename, section: 'Schriftverkehr' })).toEqual({ ok: false, reason: 'archive_document_missing' });
    expect(await archive.projectFiles({ ...renamed, action: 'list', section: '..' })).toEqual({ ok: false, reason: 'invalid_archive_path' });
    const annualGrant = await archive.remember(join(root, location.yearFolder));
    expect(await archive.write({ ...payload, id: annualGrant.id, yearFolder: 'Kalkulationen 2028' })).toEqual({ ok: false, reason: 'archive_parent_required' });
  } finally {
    expect(relative(tmpdir(), lab).split(sep)).toEqual([expect.stringMatching(/^bauplan-archive-test-/)]);
    await rm(lab, { recursive: true, force: true });
  }
});

it('exports real workbook numbers and rejects a different calculation version', async () => {
  const basis = calculateQuotePosition('2', { materialCost: '100', laborHours: '1', laborRate: '50',
    equipmentCost: '0', subcontractorCost: '0', overheadPercent: '0', riskPercent: '0', marginPercent: '0', explicitUnitPrice: '0' })!;
  const sources = { organizationId: 'firm-test', quoteId: quote.id, quoteNumber: quote.number, sources: [],
    calculations: [{ positionId: 'one', position: 1, title: 'Geländer', unit: 'm', basis }] };
  const bytes = await buildArchivedCalculationWorkbook(quote, sources);
  const workbook = XLSX.read(bytes, { type: 'array' });
  expect(workbook.SheetNames).toEqual(['Übersicht', 'Positionen']);
  expect(workbook.Sheets.Positionen.D2.v).toBe('Geländer mit Montage');
  expect(workbook.Sheets.Positionen.G2.v).toBe(100);
  expect(workbook.Sheets.Positionen.Q2.v).toBe(300);
  await expect(buildArchivedCalculationWorkbook({ ...quote, positions: [{ ...quote.positions[0], unitPrice: 175 }] }, sources)).rejects.toThrow('archive_quote_changed');
});
