import { Router, type Response } from 'express';
import { HANDOVER_HISTORY_PAGE_SIZE, INVOICE_HANDOVER_REVIEW_FILTERS, INVOICE_HANDOVER_REVIEW_PAGE_SIZE, invoiceHandoverEvidenceFilename,
  type InvoiceHandoverEvidenceSide, type InvoiceHandoverReviewQuery, type InvoiceHandoverReviewResult } from '@bauplan/common';
import { Prisma, type AccountingHandoverKind, type PrismaClient } from '@bauplan/database';
import { requireInvoiceRole, type OrganizationRequest } from '../middleware/organization';
import { HandoverError, handoverHash, handoverRowLimit, handoverSnapshot, type renderHandover } from '../domain/accountingHandover';
import type { DatevInvoiceHandoverPlan } from '../domain/invoiceHandoverBundle';
import { parseEvidenceQuery } from '../domain/managementEvidence';

const metadata = { id: true, revision: true, previousId: true, preparedAt: true, finishedAt: true,
  addedCount: true, changedCount: true, removedCount: true } satisfies Prisma.AccountingHandoverSelect;
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
type Query = NonNullable<ReturnType<typeof parseEvidenceQuery>>;
type Scope = { organizationId: string; kind: AccountingHandoverKind; period: string };
type Source<Row> = {
  kind: AccountingHandoverKind;
  readRows: (tx: Prisma.TransactionClient, organizationId: string, query: Query, now: Date) => Promise<Row[]>;
  readSnapshot: (value: unknown) => Row[];
  render: (baseline: Row[], current: Row[]) => ReturnType<typeof renderHandover>;
  filename: (period: string, revision: number, id: string) => string;
  review?: (before: Row[], current: Row[], csv: string, query: InvoiceHandoverReviewQuery) => InvoiceHandoverReviewResult;
  evidence?: (tx: Prisma.TransactionClient, organizationId: string, before: Row[], current: Row[], csv: string,
    key: string, side: InvoiceHandoverEvidenceSide) => Promise<{ filename: string; data: Uint8Array }>;
  bundle?: {
    build: (tx: Prisma.TransactionClient, organizationId: string, before: Row[], current: Row[], csv: string, filename: string) => Promise<Uint8Array>;
    filename: (period: string, revision: number, id: string) => string;
  };
  datev?: {
    plan: (tx: Prisma.TransactionClient, organizationId: string, before: Row[], current: Row[], csv: string, preparedAt: Date) => Promise<DatevInvoiceHandoverPlan>;
    build: (tx: Prisma.TransactionClient, organizationId: string, plan: DatevInvoiceHandoverPlan, part: number | null) => Promise<Uint8Array>;
    manifest: (plan: DatevInvoiceHandoverPlan, filename: (part: number) => string) => string;
    filename: (period: string, revision: number, id: string, part: number, total: number) => string;
    manifestFilename: (period: string, revision: number, id: string) => string;
  };
};

function requestScope(req: OrganizationRequest, kind: AccountingHandoverKind, params = req.query) {
  const now = new Date();
  const query = parseEvidenceQuery({ ...params, kind: 'billed' }, now);
  if (!query || !req.tenantId || Object.keys(params).some(key => key !== 'year' && key !== 'month')) throw new HandoverError('invoice_handover_period_invalid');
  const period = String(query.year) + (query.month === null ? '' : '-' + String(query.month).padStart(2, '0'));
  if (query.month !== null && period > query.today.slice(0, 7)) throw new HandoverError('invoice_handover_period_invalid');
  return { scope: { organizationId: req.tenantId, kind, period }, query, now };
}

async function activeActor(tx: Prisma.TransactionClient, req: OrganizationRequest, scope: Scope) {
  const actor = await tx.user.findFirst({ where: {
    organizationId: scope.organizationId, supabaseId: req.actorId, status: 'ACTIVE', role: req.actorRole,
  }, select: { id: true } });
  if (!actor || !req.actorId) throw new HandoverError('invoice_handover_actor_unavailable', 403);
  return actor.id;
}

async function readState(tx: Prisma.TransactionClient, scope: Scope) {
  const confirmed = await tx.accountingHandover.findFirst({ where: { ...scope, status: 'CONFIRMED' }, orderBy: { revision: 'desc' }, select: metadata });
  const pending = await tx.accountingHandover.findFirst({ where: { ...scope, status: 'PREPARED' }, select: metadata });
  if (pending && (pending.previousId !== (confirmed?.id ?? null) || pending.revision !== (confirmed?.revision ?? 0) + 1)) {
    throw new HandoverError('invoice_handover_history_invalid', 503);
  }
  return { schemaVersion: 1, ...scope, confirmed, pending };
}

function historyCursor(value: unknown) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483647) {
    throw new HandoverError('invoice_handover_history_cursor_invalid');
  }
  return Number(value);
}

function reviewQuery(page: unknown, filter: unknown, search: unknown): InvoiceHandoverReviewQuery {
  const maxPage = Math.ceil(2 * handoverRowLimit / INVOICE_HANDOVER_REVIEW_PAGE_SIZE);
  const selected = INVOICE_HANDOVER_REVIEW_FILTERS.find(option => option === filter);
  if (typeof page !== 'string' || !/^[1-9]\d{0,2}$/.test(page) || Number(page) > maxPage || !selected ||
      typeof search !== 'string' || search.length > 120 || /[\x00-\x1f\x7f]/.test(search)) {
    throw new HandoverError('invoice_handover_review_query_invalid');
  }
  return { page: Number(page), filter: selected, search: search.trim() };
}

async function readHistory(tx: Prisma.TransactionClient, scope: Scope, beforeRevision: number | null) {
  const confirmed = { ...scope, status: 'CONFIRMED' } as const;
  const anchor = beforeRevision === null ? null : await tx.accountingHandover.findFirst({
    where: { ...confirmed, revision: beforeRevision }, select: { revision: true, previousId: true },
  });
  if (beforeRevision !== null && !anchor) throw new HandoverError('invoice_handover_not_found', 404);
  const rows = await tx.accountingHandover.findMany({
    where: { ...confirmed, ...(beforeRevision === null ? {} : { revision: { lt: beforeRevision } }) },
    select: { ...metadata, finishedBy: true }, orderBy: { revision: 'desc' }, take: HANDOVER_HISTORY_PAGE_SIZE + 1,
  });
  const invalid = () => new HandoverError('invoice_handover_history_invalid', 503);
  const follows = (newer: { revision: number; previousId: string | null }, older: { id: string; revision: number } | undefined) =>
    older ? newer.revision === older.revision + 1 && newer.previousId === older.id
      : newer.revision === 1 && newer.previousId === null;
  const hasOlder = rows.length > HANDOVER_HISTORY_PAGE_SIZE;
  if ((anchor && !follows(anchor, rows[0])) || rows.some((row, index) =>
    (!row.finishedAt || !row.finishedBy)
    || ((index < rows.length - 1 || !hasOlder) && !follows(row, rows[index + 1])))) throw invalid();
  const visible = rows.slice(0, HANDOVER_HISTORY_PAGE_SIZE);
  const ids = [...new Set(visible.flatMap(row => row.finishedBy ? [row.finishedBy] : []))];
  const people = ids.length ? await tx.user.findMany({
    where: { organizationId: scope.organizationId, id: { in: ids } }, select: { id: true, firstName: true, lastName: true, email: true },
  }) : [];
  const names = new Map(people.map(person => [person.id, [person.firstName?.trim(), person.lastName?.trim()].filter(Boolean).join(' ') || person.email]));
  return {
    schemaVersion: 1, ...scope, beforeRevision, nextBeforeRevision: hasOlder ? visible[visible.length - 1].revision : null,
    entries: visible.map(({ finishedBy, ...row }) => ({ ...row, confirmedBy: finishedBy ? names.get(finishedBy) ?? null : null })),
  };
}

function singleField(body: unknown, key: string): unknown {
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 1 || !Object.prototype.hasOwnProperty.call(body, key)) {
    throw new HandoverError('invoice_handover_input_invalid');
  }
  return (body as Record<string, unknown>)[key];
}

async function writeHandover<T>(db: PrismaClient, action: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(action, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    } catch (error) {
      // Another writer may have prepared or confirmed this period during our snapshot.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || !['P2034', 'P2002'].includes(error.code)) throw error;
    }
  }
  throw new HandoverError('invoice_handover_conflict', 409);
}

function failure(res: Response, error: unknown) {
  if (error instanceof HandoverError) return res.status(error.status).json({ error: error.code });
  if (error instanceof Error && error.message === 'management_report_limit') return res.status(409).json({ error: 'management_document_export_limit' });
  return res.status(503).json({ error: 'invoice_handover_unavailable' });
}

function verifiedCsv(row: { exportText: string | null; exportSha256: string | null }) {
  if (!row.exportText || handoverHash(row.exportText) !== row.exportSha256) throw new HandoverError('invoice_handover_export_invalid', 503);
  return row.exportText;
}

export function createAccountingHandoverRouter<Row extends Prisma.InputJsonObject>(db: PrismaClient, source: Source<Row>): Router {
  const router = Router();
  const bank = source.kind === 'BANK';
  const route = bank ? '/management-report/bank-handovers' : '/management-report/invoice-handovers';
  const resource = bank ? 'BankHandover' : 'InvoiceHandover';
  const auditPrefix = bank ? 'BANK_HANDOVER' : 'INVOICE_HANDOVER';
  router.use(route, (_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); }, requireInvoiceRole('ADMIN', 'MANAGER'));
  router.get(route, async (req: OrganizationRequest, res) => {
    try {
      const { scope } = requestScope(req, source.kind);
      const data = await db.$transaction(async tx => {
        await activeActor(tx, req, scope);
        return readState(tx, scope);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });

  router.get(route + '/history', async (req: OrganizationRequest, res) => {
    try {
      const { beforeRevision: rawCursor, ...params } = req.query;
      const { scope } = requestScope(req, source.kind, params);
      const beforeRevision = historyCursor(rawCursor);
      const data = await db.$transaction(async tx => {
        await activeActor(tx, req, scope);
        return readHistory(tx, scope, beforeRevision);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });

  router.post(route, async (req: OrganizationRequest, res) => {
    try {
      const { scope, query, now } = requestScope(req, source.kind);
      const expected = singleField(req.body, 'expectedConfirmedId');
      if (expected !== null && !uuid(expected)) throw new HandoverError('invoice_handover_input_invalid');
      const result = await writeHandover(db, async tx => {
        const actor = await activeActor(tx, req, scope);
        const state = await readState(tx, scope);
        if (expected !== (state.confirmed?.id ?? null)) throw new HandoverError('invoice_handover_conflict', 409);
        if (state.pending) return { data: state, created: false, unchanged: false };
        const baseline = state.confirmed ? await tx.accountingHandover.findUniqueOrThrow({ where: { id: state.confirmed.id }, select: { snapshot: true } }) : null;
        const snapshot = handoverSnapshot(await source.readRows(tx, scope.organizationId, query, now));
        const { csv, ...counts } = source.render(baseline ? source.readSnapshot(baseline.snapshot) : [], snapshot.rows);
        if (!counts.addedCount && !counts.changedCount && !counts.removedCount) return { data: state, created: false, unchanged: true };
        const pending = await tx.accountingHandover.create({ select: metadata, data: { ...scope, ...counts,
          revision: (state.confirmed?.revision ?? 0) + 1, previousId: state.confirmed?.id ?? null, preparedBy: actor,
          snapshot, exportText: csv, exportSha256: handoverHash(csv),
        } });
        await tx.auditLog.create({ data: { organizationId: scope.organizationId, userId: actor, action: auditPrefix + '_PREPARED',
          resource, resourceId: pending.id, changes: { period: scope.period, revision: pending.revision, ...counts },
        } });
        return { data: { ...state, pending }, created: true, unchanged: false };
      });
      return res.status(result.created ? 201 : 200).json({ data: result.data, unchanged: result.unchanged });
    } catch (error) { return failure(res, error); }
  });

  router.get(route + '/:id/csv', async (req: OrganizationRequest, res) => {
    try {
      const { scope } = requestScope(req, source.kind);
      if (!uuid(req.params.id)) throw new HandoverError('invoice_handover_input_invalid');
      const row = await db.$transaction(async tx => {
        await activeActor(tx, req, scope);
        return tx.accountingHandover.findFirst({ where: { ...scope, id: req.params.id, status: { in: ['PREPARED', 'CONFIRMED'] } },
          select: { revision: true, exportText: true, exportSha256: true } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      if (!row) throw new HandoverError('invoice_handover_not_found', 404);
      const csv = verifiedCsv(row);
      return res.type('text/csv').set('X-Content-Type-Options', 'nosniff')
        .attachment(source.filename(scope.period, row.revision, req.params.id)).send(csv);
    } catch (error) { return failure(res, error); }
  });

  type ArchivedVersion = {
    scope: Scope; id: string; revision: number; preparedAt: Date; before: Row[]; current: Row[]; csv: string;
  };
  async function withArchivedVersion<Result>(req: OrganizationRequest,
    read: (tx: Prisma.TransactionClient, version: ArchivedVersion) => Result | Promise<Result>, params = req.query) {
    const { scope } = requestScope(req, source.kind, params);
    const id = req.params.id;
    if (!uuid(id)) throw new HandoverError('invoice_handover_input_invalid');
    return db.$transaction(async tx => {
      await activeActor(tx, req, scope);
      const row = await tx.accountingHandover.findFirst({
        where: { ...scope, id, status: { in: ['PREPARED', 'CONFIRMED'] } },
        select: { revision: true, preparedAt: true, previousId: true, snapshot: true, exportText: true, exportSha256: true },
      });
      if (!row) throw new HandoverError('invoice_handover_not_found', 404);
      const csv = verifiedCsv(row);
      const previous = row.previousId ? await tx.accountingHandover.findFirst({
        where: { ...scope, id: row.previousId, status: 'CONFIRMED', revision: row.revision - 1 },
        select: { snapshot: true },
      }) : null;
      if (row.revision > 1 ? !previous : row.previousId !== null) throw new HandoverError('invoice_handover_history_invalid', 503);
      const before = previous ? source.readSnapshot(previous.snapshot) : [];
      return read(tx, { scope, id, revision: row.revision, preparedAt: row.preparedAt, before, current: source.readSnapshot(row.snapshot), csv });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 60000 });
  }

  const review = source.review;
  if (review) router.get(route + '/:id/review', async (req: OrganizationRequest, res) => {
    try {
      const { page, filter, search, ...period } = req.query;
      const query = reviewQuery(page, filter, search ?? '');
      const data = await withArchivedVersion(req, (_tx, { scope, id, revision, before, current, csv }) => ({
        schemaVersion: 1, organizationId: scope.organizationId, period: scope.period, id, revision, ...query,
        ...review(before, current, csv, query),
      }), period);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });

  function sendAttachment(res: Response, filename: string, data: Uint8Array, contentType: string) {
    return res.set('X-Content-Type-Options', 'nosniff').attachment(filename).type(contentType)
      .send(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
  }

  const evidence = source.evidence;
  if (evidence) router.get(route + '/:id/review/:key/file/:side', async (req: OrganizationRequest, res) => {
    try {
      const { key, side } = req.params;
      if (!/^(?:INCOMING|OUTGOING):[a-zA-Z0-9][a-zA-Z0-9._-]{0,211}$/.test(key) ||
          (side !== 'previous' && side !== 'current')) throw new HandoverError('invoice_handover_evidence_input_invalid');
      const { revision, file } = await withArchivedVersion(req, async (tx, { scope, revision, before, current, csv }) => ({
        revision,
        file: await evidence(tx, scope.organizationId, before, current, csv, key, side),
      }));
      return sendAttachment(res, invoiceHandoverEvidenceFilename(revision, side, file.filename), file.data, 'application/octet-stream');
    } catch (error) { return failure(res, error); }
  });

  const bundle = source.bundle;
  if (bundle) router.get(route + '/:id/zip', async (req: OrganizationRequest, res) => {
    try {
      const { filename, data } = await withArchivedVersion(req, async (tx, { scope, id, revision, before, current, csv }) => ({
        filename: bundle.filename(scope.period, revision, id),
        data: await bundle.build(tx, scope.organizationId, before, current, csv, source.filename(scope.period, revision, id)),
      }));
      return sendAttachment(res, filename, data, 'application/zip');
    } catch (error) { return failure(res, error); }
  });

  const datev = source.datev;
  if (datev) {
    const withDatevVersion = <Result>(req: OrganizationRequest, read: (tx: Prisma.TransactionClient,
      version: ArchivedVersion, plan: DatevInvoiceHandoverPlan) => Result | Promise<Result>) =>
      withArchivedVersion(req, async (tx, version) => {
        const { scope, before, current, csv, preparedAt } = version;
        const plan = await datev.plan(tx, scope.organizationId, before, current, csv, preparedAt);
        return read(tx, version, plan);
      });

    router.get(route + '/:id/datev', async (req: OrganizationRequest, res) => {
      try {
        const data = await withDatevVersion(req, (_tx, _version, plan) => plan.preview);
        return res.json({ data });
      } catch (error) { return failure(res, error); }
    });

    router.get(route + '/:id/datev-manifest', async (req: OrganizationRequest, res) => {
      try {
        const { filename, csv } = await withDatevVersion(req, (_tx, { scope, id, revision }, plan) => ({
          filename: datev.manifestFilename(scope.period, revision, id),
          csv: datev.manifest(plan, part => datev.filename(scope.period, revision, id, part, plan.parts.length)),
        }));
        return res.type('text/csv').set('X-Content-Type-Options', 'nosniff').attachment(filename).send(csv);
      } catch (error) { return failure(res, error); }
    });

    router.get([route + '/:id/datev-zip', route + '/:id/datev-zip/:part'], async (req: OrganizationRequest, res) => {
      try {
        const requestedPart = req.params.part;
        if (requestedPart !== undefined && !/^[1-9]\d{0,4}$/.test(requestedPart)) throw new HandoverError('invoice_datev_part_invalid');
        const part = requestedPart === undefined ? null : Number(requestedPart);
        const { filename, data } = await withDatevVersion(req, async (tx, { scope, id, revision }, plan) => ({
          filename: datev.filename(scope.period, revision, id, part ?? 1, plan.parts.length),
          data: await datev.build(tx, scope.organizationId, plan, part),
        }));
        return sendAttachment(res, filename, data, 'application/zip');
      } catch (error) { return failure(res, error); }
    });
  }

  const finish = (status: 'CONFIRMED' | 'DISCARDED') => async (req: OrganizationRequest, res: Response) => {
    try {
      const { scope } = requestScope(req, source.kind);
      const id = req.params.id;
      const token = status === 'CONFIRMED' ? `CONFIRM_${auditPrefix}_SENT` : `DISCARD_${auditPrefix}`;
      if (!uuid(id) || singleField(req.body, 'confirmation') !== token) throw new HandoverError('invoice_handover_input_invalid');
      const data = await writeHandover(db, async tx => {
        const actor = await activeActor(tx, req, scope);
        const state = await readState(tx, scope);
        const row = await tx.accountingHandover.findUnique({
          where: { organizationId_kind_period_id: { ...scope, id } },
          select: { id: true, status: true, exportText: true, exportSha256: true, revision: true },
        });
        if (!row) throw new HandoverError('invoice_handover_not_found', 404);
        if (row.status === status) return state; // Safe replay after a lost response.
        if (row.status !== 'PREPARED' || state.pending?.id !== id) throw new HandoverError('invoice_handover_conflict', 409);
        if (status === 'CONFIRMED') verifiedCsv(row);
        const updated = await tx.accountingHandover.update({ where: { id }, select: metadata,
          data: { status, finishedBy: actor, finishedAt: new Date(),
            ...(status === 'DISCARDED' ? { snapshot: Prisma.DbNull, exportText: null, exportSha256: null } : {}) },
        });
        await tx.auditLog.create({ data: { organizationId: scope.organizationId, userId: actor,
          action: `${auditPrefix}_${status}`, resource, resourceId: id,
          changes: { period: scope.period, revision: row.revision },
        } });
        return { ...state, pending: null, confirmed: status === 'CONFIRMED' ? updated : state.confirmed };
      });
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  };
  router.post(route + '/:id/confirm', finish('CONFIRMED'));
  router.post(route + '/:id/discard', finish('DISCARDED'));
  return router;
}
