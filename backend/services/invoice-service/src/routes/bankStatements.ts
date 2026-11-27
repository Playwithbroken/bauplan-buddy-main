import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { Router, type Response } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { requireInvoiceRole, type OrganizationRequest } from '../middleware/organization';
import { bankEntryLimit, bankImportLimit, bankRowLimit, bankSourceFormat, BankStatementError, parseBankSourceInput, parseBankStatementCsv, sha256, type CamtBatch, type ParsedBankRow } from '../domain/bankStatement';
import { parseBankStatementCamt } from '../domain/bankStatementCamt';
import { bankProfileLimit, parseBankProfileInput, presentBankProfile } from '../domain/bankCsvProfile';
import { readBankImportReconciliation } from '../domain/managementBankPayments';

const router: Router = Router(); const db = getPrismaClient();
const prefix = '/bank-statement-imports';
const include = { profile: true, rows: { orderBy: { rowNumber: 'asc' as const }, take: bankRowLimit + 1, include: { entry: true } } };
const metadataSelect = { id: true, organizationId: true, accountIban: true, fileName: true, sourceFormat: true, sourceSha256: true, rowCount: true, newCount: true, duplicateCount: true, importedBy: true, createdAt: true, profileId: true, profileSha256: true, profile: true };
const failure = (error: unknown, res: Response) => {
  if (error instanceof BankStatementError) return res.status(error.status).json({ error: error.code, ...(error.row ? { row: error.row } : {}) });
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) return res.status(409).json({ error: 'bank_import_conflict' });
  console.warn('bank_import_unavailable', { category: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : error instanceof Error ? error.name : 'unknown' });
  return res.status(503).json({ error: 'bank_import_unavailable' });
};
type Profile = ReturnType<typeof presentBankProfile>;
type BankSource = ReturnType<typeof parseBankSourceInput>;
const profileSummary = (profile: Profile | null) => profile ? { id: profile.id, name: profile.name, sha256: profile.sha256 } : null;
async function loadProfile(tx: Prisma.TransactionClient, organizationId: string, input: ReturnType<typeof parseBankSourceInput>) {
  if (!input.profileId) return null;
  const saved = await tx.bankCsvProfile.findFirst({ where: { organizationId, id: input.profileId } });
  if (!saved) throw new BankStatementError('bank_profile_not_found', 404);
  const profile = presentBankProfile(saved);
  if (profile.sha256 !== input.profileSha256) throw new BankStatementError('bank_profile_changed', 409);
  return profile;
}
function parseSource(input: Pick<BankSource, 'sourceText' | 'sourceFormat' | 'accountIban'>, profile: Profile | null) {
  return input.sourceFormat === 'CAMT_053' ? parseBankStatementCamt(input.sourceText, input.accountIban)
    : parseBankStatementCsv(input.sourceText, new Date(), profile?.definition);
}
function presentRows<Row extends ParsedBankRow & { duplicate: boolean; entryId?: string }>(organizationId: string,
  input: Pick<BankSource, 'accountIban' | 'fileName' | 'sourceFormat' | 'sourceSha256'>, entries: Row[], profile: Profile | null) {
  let credits = new Prisma.Decimal(0); let debits = new Prisma.Decimal(0);
  for (const entry of entries) { const value = new Prisma.Decimal(entry.amount); if (value.gt(0)) credits = credits.plus(value); else debits = debits.plus(value); }
  return { schemaVersion: 1 as const, organizationId, accountIban: input.accountIban, fileName: input.fileName, sourceFormat: input.sourceFormat, sourceSha256: input.sourceSha256, profile: profileSummary(profile),
    rowCount: entries.length, newCount: entries.filter(row => !row.duplicate).length, duplicateCount: entries.filter(row => row.duplicate).length,
    creditsAmount: credits.toFixed(2), debitsAmount: debits.toFixed(2), entries };
}
async function classify(tx: Prisma.TransactionClient, organizationId: string, input: BankSource, parsed: ParsedBankRow[]) {
  const days = (rows: ParsedBankRow[]) => [...new Set(rows.map(row => row.bookingDate))].map(date => new Date(date + 'T00:00:00Z'));
  const batchDays = days(parsed.filter(row => row.camtBatch));
  const existing = await tx.bankStatementEntry.findMany({ where: { organizationId, accountIban: input.accountIban, OR: [
    { bookingId: { in: parsed.map(row => row.bookingId) } },
    { firstImport: { sourceFormat: { not: input.sourceFormat } }, bookingDate: { in: days(parsed) } },
    { camtBatch: { not: Prisma.DbNull }, bookingDate: { in: days(parsed) } },
    ...(batchDays.length ? [{ camtBatch: { equals: Prisma.DbNull }, bookingDate: { in: batchDays } }] : []),
  ] }, select: { id: true, bookingId: true, contentSha256: true, bookingDate: true, amount: true, camtBatch: true, firstImport: { select: { sourceFormat: true } } } });
  const byId = new Map(existing.map(row => [row.bookingId, row]));
  const byDay = new Map<string, (typeof existing)[number][]>();
  for (const row of existing) {
    const day = row.bookingDate.toISOString().slice(0, 10);
    const entries = byDay.get(day) ?? [];
    entries.push(row); byDay.set(day, entries);
  }
  const componentCouldMatch = (batch: CamtBatch, total: string, candidate: string) => {
    if (batch.details.some(detail => detail.amount === candidate)) return true;
    if (batch.detailStatus === 'complete' || total.startsWith('-') !== candidate.startsWith('-')) return false;
    const magnitude = (amount: string) => BigInt(amount.replace(/^-/, '').replace('.', ''));
    const known = batch.details.reduce((sum, detail) => sum + (detail.amount === null ? 0n : magnitude(detail.amount)), 0n);
    return magnitude(candidate) <= magnitude(total) - known;
  };
  return parsed.map(row => {
    const found = byId.get(row.bookingId);
    if (found && found.contentSha256 !== row.contentSha256) throw new BankStatementError('bank_booking_id_conflict', 409, row.rowNumber + 1);
    const ambiguous = !found && byDay.get(row.bookingDate)?.find(existingRow => {
      const amount = existingRow.amount.toFixed(2);
      if (existingRow.firstImport.sourceFormat !== input.sourceFormat && amount === row.amount) return true;
      if (row.camtBatch && !existingRow.camtBatch) return row.amount === amount || componentCouldMatch(row.camtBatch, row.amount, amount);
      if (!row.camtBatch && existingRow.camtBatch) return row.amount === amount || componentCouldMatch(existingRow.camtBatch as CamtBatch, amount, row.amount);
      return false;
    });
    if (ambiguous) {
      const code = row.camtBatch || ambiguous.camtBatch ? 'bank_camt_batch_overlap' : 'bank_cross_format_overlap';
      throw new BankStatementError(code, 409, row.rowNumber + 1);
    }
    return { ...row, duplicate: Boolean(found), ...(found ? { entryId: found.id } : {}) };
  });
}
type SavedImport = Prisma.BankStatementImportGetPayload<{ include: typeof include }>;
function presentImport(saved: SavedImport) {
  if (sha256(saved.sourceCsv) !== saved.sourceSha256) throw new BankStatementError('bank_import_integrity_invalid', 503);
  const sourceFormat = bankSourceFormat(saved.fileName);
  if (!sourceFormat || sourceFormat !== saved.sourceFormat || (sourceFormat === 'CAMT_053' && saved.profileId !== null)) throw new BankStatementError('bank_import_integrity_invalid', 503);
  let parsed: ParsedBankRow[]; let profile: Profile | null;
  try {
    profile = saved.profile ? presentBankProfile(saved.profile) : null;
    if (profile ? profile.id !== saved.profileId || profile.organizationId !== saved.organizationId || profile.sha256 !== saved.profileSha256 : saved.profileId !== null || saved.profileSha256 !== null) throw new Error('invalid');
    parsed = parseSource({ accountIban: saved.accountIban, sourceText: saved.sourceCsv, sourceFormat }, profile);
  } catch { throw new BankStatementError('bank_import_integrity_invalid', 503); }
  if (parsed.length !== saved.rowCount || saved.rows.length !== parsed.length) throw new BankStatementError('bank_import_integrity_invalid', 503);
  const entries = parsed.map((row, index) => {
    const stored = saved.rows[index]; const entry = stored.entry;
    if (stored.rowNumber !== row.rowNumber || stored.organizationId !== saved.organizationId || entry.organizationId !== saved.organizationId || entry.accountIban !== saved.accountIban
      || entry.contentSha256 !== row.contentSha256 || !isDeepStrictEqual(entry.camtBatch, row.camtBatch ?? null) || entry.bookingId !== row.bookingId || entry.bookingDate.toISOString().slice(0, 10) !== row.bookingDate || entry.amount.toFixed(2) !== row.amount || entry.name !== row.name || entry.purpose !== row.purpose || entry.currency !== row.currency
      || stored.duplicate !== (entry.firstImportId !== saved.id)) throw new BankStatementError('bank_import_integrity_invalid', 503);
    return { ...row, duplicate: stored.duplicate, entryId: entry.id };
  });
  const data = presentRows(saved.organizationId, { ...saved, sourceFormat }, entries, profile);
  if (data.newCount !== saved.newCount || data.duplicateCount !== saved.duplicateCount) throw new BankStatementError('bank_import_integrity_invalid', 503);
  return { ...data, id: saved.id, importedBy: saved.importedBy, createdAt: saved.createdAt.toISOString() };
}
export async function verifiedBankEntry(tx: Prisma.TransactionClient, organizationId: string, entryId: string) {
  const entry = await tx.bankStatementEntry.findFirst({ where: { organizationId, id: entryId } });
  if (!entry) throw new BankStatementError('bank_entry_not_found', 404);
  const source = await tx.bankStatementImport.findFirst({ where: { organizationId, id: entry.firstImportId }, include });
  const parsed = source && presentImport(source).entries.find(row => row.entryId === entry.id);
  if (!source || !parsed) throw new BankStatementError('bank_import_integrity_invalid', 503);
  return { entry, source, parsed };
}
router.post(`${prefix}/preview`, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (Object.keys(req.query).length) throw new BankStatementError('bank_input_invalid');
    const input = parseBankSourceInput(req.body);
    const data = await db.$transaction(async tx => {
      const profile = await loadProfile(tx, req.tenantId!, input); const parsed = parseSource(input, profile);
      const sameSource = await tx.bankStatementImport.findUnique({ where: { organizationId_accountIban_sourceSha256: { organizationId: req.tenantId!, accountIban: input.accountIban, sourceSha256: input.sourceSha256 } } });
      if (sameSource && (sameSource.profileId !== input.profileId || sameSource.profileSha256 !== input.profileSha256)) throw new BankStatementError('bank_source_profile_conflict', 409);
      return presentRows(req.tenantId!, input, await classify(tx, req.tenantId!, input, parsed), profile);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});
router.post(prefix, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (Object.keys(req.query).length) throw new BankStatementError('bank_input_invalid');
    const input = parseBankSourceInput(req.body, true); const organizationId = req.tenantId!;
    const result = await db.$transaction(async tx => {
      // One tenant-level lock serializes overlapping imports and capacity checks.
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`);
      const profile = await loadProfile(tx, organizationId, input); const parsed = parseSource(input, profile);
      const replay = await tx.bankStatementImport.findUnique({ where: { organizationId_idempotencyKey: { organizationId, idempotencyKey: input.idempotencyKey } }, include });
      if (replay) {
        if (replay.requestHash !== input.requestHash) throw new BankStatementError('bank_idempotency_conflict', 409);
        return { data: presentImport(replay), replayed: true };
      }
      const sameSource = await tx.bankStatementImport.findUnique({ where: { organizationId_accountIban_sourceSha256: { organizationId, accountIban: input.accountIban, sourceSha256: input.sourceSha256 } }, include });
      if (sameSource) {
        if (sameSource.profileId !== input.profileId || sameSource.profileSha256 !== input.profileSha256) throw new BankStatementError('bank_source_profile_conflict', 409);
        return { data: presentImport(sameSource), replayed: true };
      }
      const entries = await classify(tx, organizationId, input, parsed); const newCount = entries.filter(row => !row.duplicate).length;
      const [count, importCount] = await Promise.all([tx.bankStatementEntry.count({ where: { organizationId } }), tx.bankStatementImport.count({ where: { organizationId } })]);
      if (count + newCount > bankEntryLimit || importCount >= bankImportLimit) throw new BankStatementError('bank_storage_limit', 409);
      const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId!, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
      if (!actor) throw new BankStatementError('bank_actor_unavailable', 403);
      const { sourceText, ...metadata } = input;
      const saved = await tx.bankStatementImport.create({ data: { ...metadata, sourceCsv: sourceText, organizationId, rowCount: entries.length, newCount,
        duplicateCount: entries.length - newCount, importedBy: actor.id } });
      const values = entries.map(row => ({ ...row, entryId: row.entryId ?? randomUUID() }));
      if (newCount) await tx.bankStatementEntry.createMany({ data: values.filter(row => !row.duplicate).map(({ entryId, rowNumber: _number, duplicate: _duplicate, bookingDate, ...row }) => ({ ...row, id: entryId, organizationId, accountIban: input.accountIban, firstImportId: saved.id, bookingDate: new Date(bookingDate + 'T00:00:00Z') })) });
      await tx.bankStatementImportRow.createMany({ data: values.map(row => ({ organizationId, importId: saved.id, rowNumber: row.rowNumber, entryId: row.entryId, duplicate: row.duplicate })) });
      const complete = await tx.bankStatementImport.findUniqueOrThrow({ where: { id: saved.id }, include });
      // Force deferred completeness errors before reporting success (Prisma 5 commit quirk).
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
      return { data: presentImport(complete), replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { return failure(error, res); }
});
router.get(prefix, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (Object.keys(req.query).some(key => key !== 'page') || (req.query.page !== undefined && (typeof req.query.page !== 'string' || !/^(?:0|[1-9]\d{0,3})$/.test(req.query.page)))) throw new BankStatementError('bank_input_invalid');
    const page = Number(req.query.page ?? 0); const organizationId = req.tenantId!;
    const data = await db.$transaction(async tx => ({ schemaVersion: 1, organizationId, page,
      total: await tx.bankStatementImport.count({ where: { organizationId } }),
      imports: (await tx.bankStatementImport.findMany({ where: { organizationId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: page * 20, take: 20, select: metadataSelect })).map(({ profile: savedProfile, profileId, profileSha256, ...item }) => {
        const profile = savedProfile ? presentBankProfile(savedProfile) : null;
        if (profile ? profile.organizationId !== organizationId || profile.id !== profileId || profile.sha256 !== profileSha256 : profileId !== null || profileSha256 !== null) throw new BankStatementError('bank_import_integrity_invalid', 503);
        if (bankSourceFormat(item.fileName) !== item.sourceFormat || (item.sourceFormat === 'CAMT_053' && profile)) throw new BankStatementError('bank_import_integrity_invalid', 503);
        return { ...item, profile: profileSummary(profile) };
      }),
    }), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});
router.get(`${prefix}/:id/reconciliation`, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const { id } = req.params;
  const organizationId = req.tenantId!;
  try {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id) || Object.keys(req.query).length) throw new BankStatementError('bank_input_invalid');
    const data = await db.$transaction(async tx => {
      const saved = await tx.bankStatementImport.findFirst({ where: { organizationId, id }, include });
      if (!saved) throw new BankStatementError('bank_import_not_found', 404);
      const { entries, sourceSha256 } = presentImport(saved);
      const rows = await readBankImportReconciliation(tx, organizationId, entries);
      return { schemaVersion: 1, organizationId, importId: id, sourceSha256, rows };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});
router.get(`${prefix}/:id`, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(req.params.id) || Object.keys(req.query).length) throw new BankStatementError('bank_input_invalid');
    const data = await db.$transaction(async tx => {
      const saved = await tx.bankStatementImport.findFirst({ where: { organizationId: req.tenantId!, id: req.params.id }, include });
      return saved ? presentImport(saved) : null;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return data ? res.json({ data }) : res.status(404).json({ error: 'bank_import_not_found' });
  } catch (error) { return failure(error, res); }
});
router.get('/bank-statement-entries/:entryId/source', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const { entryId } = req.params;
  const { detailNumber } = req.query;
  try {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(entryId) || Object.keys(req.query).some(key => key !== 'detailNumber')
      || (detailNumber !== undefined && (typeof detailNumber !== 'string' || !/^[1-9]\d{0,2}$/.test(detailNumber)
        || Number(detailNumber) > bankRowLimit))) throw new BankStatementError('bank_input_invalid');
    const organizationId = req.tenantId!;
    const data = await db.$transaction(async tx => {
      const { source, parsed } = await verifiedBankEntry(tx, organizationId, entryId);
      const detailIndex = detailNumber === undefined ? null : Number(detailNumber);
      const detail = detailIndex === null ? null : parsed.camtBatch?.details[detailIndex - 1];
      if (detailIndex !== null && !detail?.amount) throw new BankStatementError('bank_camt_detail_not_found', 404);
      return {
        schemaVersion: 1, organizationId, entryId, bookingId: parsed.bookingId, bookingDate: parsed.bookingDate, currency: parsed.currency,
        amount: parsed.amount, name: parsed.name, purpose: parsed.purpose, batch: Boolean(parsed.camtBatch),
        detail: detail && { number: detailIndex, ...detail },
        accountSuffix: source.accountIban.slice(-4), sourceFormat: source.sourceFormat, fileName: source.fileName,
        sourceSha256: source.sourceSha256, importedAt: source.createdAt.toISOString(),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});
const profilePrefix = '/bank-csv-profiles';
router.get(profilePrefix, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (Object.keys(req.query).length) throw new BankStatementError('bank_profile_invalid');
    const profiles = await db.bankCsvProfile.findMany({ where: { organizationId: req.tenantId! }, orderBy: [{ name: 'asc' }, { id: 'asc' }], take: bankProfileLimit + 1 });
    if (profiles.length > bankProfileLimit) throw new BankStatementError('bank_profile_integrity_invalid', 503);
    return res.json({ data: { schemaVersion: 1, organizationId: req.tenantId!, profiles: profiles.map(presentBankProfile) } });
  } catch (error) { return failure(error, res); }
});
router.post(profilePrefix, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (Object.keys(req.query).length) throw new BankStatementError('bank_profile_invalid');
    const input = parseBankProfileInput(req.body); const organizationId = req.tenantId!;
    const result = await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`);
      const replay = await tx.bankCsvProfile.findUnique({ where: { organizationId_idempotencyKey: { organizationId, idempotencyKey: input.idempotencyKey } } });
      if (replay) {
        if (replay.requestHash !== input.requestHash) throw new BankStatementError('bank_idempotency_conflict', 409);
        return { data: presentBankProfile(replay), replayed: true };
      }
      const existing = await tx.bankCsvProfile.findFirst({ where: { organizationId, OR: [{ name: input.name }, { definitionSha256: input.definitionSha256 }] } });
      if (existing) throw new BankStatementError('bank_profile_exists', 409);
      if (await tx.bankCsvProfile.count({ where: { organizationId } }) >= bankProfileLimit) throw new BankStatementError('bank_profile_limit', 409);
      const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId!, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
      if (!actor) throw new BankStatementError('bank_actor_unavailable', 403);
      const saved = await tx.bankCsvProfile.create({ data: { ...input, organizationId, createdBy: actor.id } });
      return { data: presentBankProfile(saved), replayed: false };
    });
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { return failure(error, res); }
});
export default router;
