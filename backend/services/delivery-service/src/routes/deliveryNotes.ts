import { randomUUID } from 'node:crypto';
import { Router, type Response } from 'express';
import { DeliveryAcceptanceOutcome, DeliveryNoteStatus, getPrismaClient, Prisma } from '@bauplan/database';
import { requireDeliveryRole, type OrganizationRequest } from '../middleware/organization';
import { deliveryNotePdfFilename, renderDeliveryNotePdf } from '../domain/deliveryNotePdf';
import { parsePngSignature } from '../domain/signatureEvidence';
import { freezeDocumentTemplate, parseDocumentTemplate, parsePositionTitle, positionTitleFields, POSITION_DESCRIPTION_MAX } from '@bauplan/common';

const router: Router = Router();
const db = getPrismaClient();
const statusMap = { draft: DeliveryNoteStatus.DRAFT, sent: DeliveryNoteStatus.SENT, delivered: DeliveryNoteStatus.DELIVERED, accepted: DeliveryNoteStatus.ACCEPTED, cancelled: DeliveryNoteStatus.CANCELLED } as const;
export const deliveryNoteTransitions: Record<DeliveryNoteStatus, DeliveryNoteStatus[]> = { DRAFT: [DeliveryNoteStatus.SENT, DeliveryNoteStatus.CANCELLED], SENT: [DeliveryNoteStatus.DELIVERED, DeliveryNoteStatus.CANCELLED], DELIVERED: [DeliveryNoteStatus.ACCEPTED], ACCEPTED: [], CANCELLED: [] };
export const canTransitionDeliveryNote = (current: DeliveryNoteStatus, next: DeliveryNoteStatus) => deliveryNoteTransitions[current].includes(next);
export const deliveryNoteReleaseIssues = (note: { deliveryDate: Date | null; recipientName: string | null; deliveryAddress: string | null; items: unknown[] }) => [
  !note.deliveryDate ? 'deliveryDate' : null,
  !note.recipientName?.trim() ? 'recipientName' : null,
  !note.deliveryAddress?.trim() ? 'deliveryAddress' : null,
  note.items.length < 1 ? 'items' : null,
].filter((value): value is string => Boolean(value));
export const presentDeliveryPosition = <T extends { metadata?: unknown }>(item: T, includePrices = false) => ({
  ...Object.fromEntries(Object.entries(item).filter(([key]) => includePrices || !['unitPrice', 'unitPriceSnapshot', 'costPrice', 'costNote', 'metadata'].includes(key))),
  ...(!includePrices && item.metadata ? { metadata: positionTitleFields(item.metadata).title ? { positionTitle: positionTitleFields(item.metadata).title } : null } : {}),
  ...positionTitleFields(item.metadata),
});
export const presentDeliveryNote = <T extends { status: DeliveryNoteStatus; acceptanceOutcome?: DeliveryAcceptanceOutcome | null; acceptanceSignature?: Buffer | null; items?: Array<{ metadata?: unknown }> }>(note: T, includePrices = false) => {
  const { acceptanceSignature, ...safeNote } = note;
  return { ...safeNote, ...(note.items ? { items: note.items.map(item => presentDeliveryPosition(item, includePrices)) } : {}), hasAcceptanceSignature: Boolean(acceptanceSignature), status: note.status.toLowerCase(), acceptanceOutcome: note.acceptanceOutcome?.toLowerCase() ?? null };
};
const validDate = (value: unknown) => { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null; const date = new Date(`${value}T00:00:00.000Z`); return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null; };
const normalizeDeliveryItems = (value: unknown) => {
  const items = Array.isArray(value) ? value : [];
  if (items.length < 1 || items.length > 200) throw new Error('delivery_note_input_invalid');
  const normalized = items.map((item: Record<string, unknown>) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('delivery_note_item_invalid');
    const title = parsePositionTitle(item.title);
    if (title === null) throw new Error('delivery_note_item_invalid');
    const metadata = item.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata) ? item.metadata as Record<string, Prisma.InputJsonValue> : {};
    const description = typeof item.description === 'string' ? item.description.trim() : ''; const unit = typeof item.unit === 'string' ? item.unit.trim() : 'Stk'; const quantityText = String(item.quantity ?? ''); const deliveredQuantityText = String(item.deliveredQuantity ?? item.quantity ?? ''); const quantity = Number(quantityText); const deliveredQuantity = Number(deliveredQuantityText); const articleNumber = typeof item.articleNumber === 'string' ? item.articleNumber.trim() : ''; const unitPriceText = item.unitPriceSnapshot === undefined || item.unitPriceSnapshot === null || item.unitPriceSnapshot === '' ? null : String(item.unitPriceSnapshot); const currencySnapshot = typeof item.currencySnapshot === 'string' ? item.currencySnapshot.trim().toUpperCase() : 'EUR';
    if (!description || description.length > POSITION_DESCRIPTION_MAX || articleNumber.length > 80 || !unit || unit.length > 30 || !/^\d+(?:\.\d{1,3})?$/.test(quantityText) || !/^\d+(?:\.\d{1,3})?$/.test(deliveredQuantityText) || (unitPriceText !== null && !/^\d+(?:\.\d{1,4})?$/.test(unitPriceText)) || !/^[A-Z]{3}$/.test(currencySnapshot) || !Number.isFinite(quantity) || !Number.isFinite(deliveredQuantity) || quantity <= 0 || deliveredQuantity <= 0 || deliveredQuantity > quantity) throw new Error('delivery_note_item_invalid');
    return { articleNumber: articleNumber || null, description, unit, quantity: new Prisma.Decimal(quantityText), deliveredQuantity: new Prisma.Decimal(deliveredQuantityText), unitPriceSnapshot: unitPriceText === null ? null : new Prisma.Decimal(unitPriceText), currencySnapshot, quoteItemId: typeof item.quoteItemId === 'string' && item.quoteItemId.trim() ? item.quoteItemId.trim() : undefined,
      metadata: { ...metadata, positionTitle: title ?? null } as Prisma.InputJsonObject };
  });
  const sourceIds = normalized.flatMap((item) => item.quoteItemId ? [item.quoteItemId] : []);
  if (new Set(sourceIds).size !== sourceIds.length) throw new Error('delivery_note_source_invalid');
  return { normalized, sourceIds };
};
const validateDeliverySources = async (tx: Prisma.TransactionClient, organizationId: string, projectId: string, quoteId: string | null, normalized: ReturnType<typeof normalizeDeliveryItems>['normalized'], sourceIds: string[], excludedDeliveryNoteId?: string) => {
  if (!sourceIds.length) return;
  if (!quoteId) throw new Error('delivery_note_source_invalid');
  const sources = await tx.quoteItem.findMany({ where: { id: { in: sourceIds }, quoteId, quote: { organizationId } }, select: { id: true, position: true, description: true, quantity: true, unit: true, unitPrice: true, metadata: true, quote: { select: { currency: true } } } });
  if (sources.length !== sourceIds.length) throw new Error('delivery_note_source_invalid');
  for (const source of sources) {
    const input = normalized.find((item) => item.quoteItemId === source.id)!;
    const prior = await tx.deliveryNoteItem.aggregate({ where: { quoteItemId: source.id, deliveryNote: { organizationId, projectId, status: { not: DeliveryNoteStatus.CANCELLED }, ...(excludedDeliveryNoteId ? { id: { not: excludedDeliveryNoteId } } : {}) } }, _sum: { deliveredQuantity: true } });
    if (!input.quantity.equals(source.quantity) || (prior._sum.deliveredQuantity ?? new Prisma.Decimal(0)).plus(input.deliveredQuantity).gt(source.quantity)) throw new Error('delivery_note_quantity_exceeded');
    const metadata = source.metadata && typeof source.metadata === 'object' && !Array.isArray(source.metadata) ? source.metadata as Record<string, Prisma.JsonValue> : {};
    const sourceArticleNumber = [metadata.articleNumber, metadata.sku, metadata.itemNumber].find((value) => typeof value === 'string' && value.trim());
    const title = parsePositionTitle(metadata.positionTitle);
    if (title === null || !source.description.trim() || source.description.trim().length > POSITION_DESCRIPTION_MAX) throw new Error('delivery_note_item_invalid');
    input.metadata = { ...input.metadata, positionTitle: title ?? null };
    input.description = source.description; input.unit = source.unit; input.articleNumber = typeof sourceArticleNumber === 'string' ? sourceArticleNumber.trim().slice(0, 80) : `POS-${source.position}`; input.unitPriceSnapshot = source.unitPrice; input.currencySnapshot = source.quote.currency;
  }
};
const audit = (tx: Prisma.TransactionClient, req: OrganizationRequest, action: string, id: string, payload: Prisma.InputJsonValue) => tx.procurementAuditEvent.create({ data: { id: randomUUID(), organizationId: req.tenantId!, actorId: req.actorId!, actorRole: req.actorRole!, action, entityType: 'DeliveryNote', entityId: id, payload } });
const deliveryHistoryActions = ['DELIVERY_NOTE_CREATED', 'DELIVERY_NOTE_DRAFT_UPDATED', 'DELIVERY_NOTE_STATUS_CHANGED', 'DELIVERY_NOTE_RESERVATION_RESOLVED'];
const historyPayload = (value: Prisma.JsonValue) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, Prisma.JsonValue> : {};
const fail = (res: Response, error: unknown) => { const message = error instanceof Error ? error.message : 'delivery_request_failed'; const status = message.endsWith('_not_found') ? 404 : new Set(['delivery_note_version_conflict', 'delivery_note_transition_invalid', 'delivery_note_number_conflict', 'delivery_note_quantity_exceeded', 'delivery_note_draft_locked', 'delivery_note_release_incomplete', 'delivery_note_reservation_not_open']).has(message) ? 409 : 400; return res.status(status).json({ error: message }); };

router.get('/', requireDeliveryRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const status = typeof req.query.status === 'string' ? statusMap[req.query.status.toLowerCase() as keyof typeof statusMap] : undefined;
    if (req.query.status && !status) throw new Error('delivery_note_status_invalid');
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    const customerId = typeof req.query.customerId === 'string' ? req.query.customerId : undefined;
    const notes = await db.deliveryNote.findMany({ where: { organizationId: req.tenantId!, status, projectId, customerId }, include: { project: { select: { id: true, name: true, number: true } }, items: true }, orderBy: { issuedAt: 'desc' } });
    return res.json({ data: notes.map(note => presentDeliveryNote(note, req.actorRole !== 'USER')) });
  } catch (error) { return fail(res, error); }
});

router.get('/projects/:projectId', requireDeliveryRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try { if (!await db.project.findFirst({ where: { id: req.params.projectId, organizationId: req.tenantId! }, select: { id: true } })) throw new Error('project_not_found'); const notes = await db.deliveryNote.findMany({ where: { projectId: req.params.projectId, organizationId: req.tenantId! }, include: { items: true }, orderBy: { issuedAt: 'desc' } }); return res.json({ data: notes.map(note => presentDeliveryNote(note, req.actorRole !== 'USER')) }); }
  catch (error) { return fail(res, error); }
});

router.get('/projects/:projectId/options', requireDeliveryRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const project = await db.project.findFirst({ where: { id: req.params.projectId, organizationId: req.tenantId! }, select: { id: true, number: true, name: true, customerId: true, quoteId: true } });
    if (!project) throw new Error('project_not_found');
    const quoteItems = project.quoteId ? await db.quoteItem.findMany({ where: { quoteId: project.quoteId, quote: { organizationId: req.tenantId! } }, select: { id: true, position: true, description: true, quantity: true, unit: true, unitPrice: true, metadata: true, quote: { select: { currency: true } } }, orderBy: { position: 'asc' } }) : [];
    const delivered = quoteItems.length ? await db.deliveryNoteItem.groupBy({ by: ['quoteItemId'], where: { quoteItemId: { in: quoteItems.map((item) => item.id) }, deliveryNote: { organizationId: req.tenantId!, projectId: project.id, status: { not: DeliveryNoteStatus.CANCELLED } } }, _sum: { deliveredQuantity: true } }) : [];
    const deliveredByItem = new Map(delivered.map((entry) => [entry.quoteItemId, entry._sum.deliveredQuantity ?? new Prisma.Decimal(0)]));
    return res.json({ data: { project, items: quoteItems.map((item) => { const deliveredQuantity = deliveredByItem.get(item.id) ?? new Prisma.Decimal(0); const metadata = item.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata) ? item.metadata as Record<string, Prisma.JsonValue> : {}; const article = [metadata.articleNumber, metadata.sku, metadata.itemNumber].find((value) => typeof value === 'string' && value.trim()); return { id: item.id, position: item.position, ...positionTitleFields(item.metadata), description: item.description, quantity: item.quantity, unit: item.unit, ...(req.actorRole !== 'USER' ? { unitPrice: item.unitPrice } : {}), currency: item.quote.currency, articleNumber: typeof article === 'string' ? article.trim() : `POS-${item.position}`, deliveredQuantity, remainingQuantity: Prisma.Decimal.max(new Prisma.Decimal(0), item.quantity.minus(deliveredQuantity)) }; }) } });
  } catch (error) { return fail(res, error); }
});

const createHandler = async (req: OrganizationRequest, res: Response) => {
  try {
    if (req.body.documentTemplate !== undefined && !parseDocumentTemplate(req.body.documentTemplate)) throw new Error('document_template_invalid');
    const projectId = req.params.projectId || (typeof req.body.projectId === 'string' ? req.body.projectId : '');
    const customerId = typeof req.body.customerId === 'string' ? req.body.customerId.trim() : '';
    const deliveryDate = validDate(req.body.deliveryDate ?? req.body.issueDate ?? new Date().toISOString().slice(0, 10));
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
    const recipientName = typeof req.body.recipientName === 'string' ? req.body.recipientName.trim() : '';
    const deliveryAddress = typeof req.body.deliveryAddress === 'string' ? req.body.deliveryAddress.trim() : '';
    const orderReference = typeof req.body.orderReference === 'string' ? req.body.orderReference.trim() : '';
    if (!projectId || !customerId || customerId.length > 128 || !deliveryDate || notes.length > 1000 || recipientName.length > 200 || deliveryAddress.length > 500 || orderReference.length > 200 || req.body.confirmation !== 'CREATE_DELIVERY_NOTE') throw new Error('delivery_note_input_invalid');
    const { normalized, sourceIds } = normalizeDeliveryItems(req.body.items);
    const note = await db.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${req.tenantId!}, 0))`);
      const project = await tx.project.findFirst({ where: { id: projectId, organizationId: req.tenantId!, customerId, status: { notIn: ['COMPLETED', 'CANCELLED'] } }, select: { id: true, quoteId: true } });
      if (!project) throw new Error('project_not_found');
      const customer = await tx.businessPartner.findFirst({ where: { id: customerId, organizationId: req.tenantId!, roles: { has: 'CUSTOMER' }, status: 'ACTIVE' }, select: { id: true } });
      if (!customer) throw new Error('customer_not_active');
      await validateDeliverySources(tx, req.tenantId!, projectId, project.quoteId, normalized, sourceIds);
      const count = await tx.deliveryNote.count({ where: { organizationId: req.tenantId! } }); const number = `LS-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
      const documentTemplate = await freezeDocumentTemplate(tx, req.tenantId!, 'deliveryNote', customerId, req.body.documentTemplate);
      try { const created = await tx.deliveryNote.create({ data: { documentTemplate: documentTemplate as unknown as Prisma.InputJsonValue, number, organizationId: req.tenantId!, projectId, customerId, deliveryDate, issuedBy: req.actorId!, recipientName: recipientName || undefined, deliveryAddress: deliveryAddress || undefined, orderReference: orderReference || undefined, notes: notes || undefined, items: { create: normalized } }, include: { items: true } }); await audit(tx, req, 'DELIVERY_NOTE_CREATED', created.id, { number, projectId, customerId, version: created.version, deliveryDate: deliveryDate.toISOString().slice(0, 10) }); return created; }
      catch (error) { if (typeof error === 'object' && error && 'code' in error && String((error as { code?: unknown }).code) === 'P2002') throw new Error('delivery_note_number_conflict'); throw error; }
    });
    return res.status(201).json({ data: presentDeliveryNote(note, req.actorRole !== 'USER') });
  } catch (error) { return fail(res, error); }
};
router.post('/', requireDeliveryRole('ADMIN', 'MANAGER'), createHandler);
router.post('/projects/:projectId', requireDeliveryRole('ADMIN', 'MANAGER'), createHandler);

router.patch('/:id', requireDeliveryRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    if (req.body.documentTemplate !== undefined && !parseDocumentTemplate(req.body.documentTemplate)) throw new Error('document_template_invalid');
    const expectedVersion = Number(req.body.expectedVersion);
    const deliveryDate = validDate(req.body.deliveryDate ?? req.body.issueDate);
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
    const recipientName = typeof req.body.recipientName === 'string' ? req.body.recipientName.trim() : '';
    const deliveryAddress = typeof req.body.deliveryAddress === 'string' ? req.body.deliveryAddress.trim() : '';
    const orderReference = typeof req.body.orderReference === 'string' ? req.body.orderReference.trim() : '';
    if (!Number.isInteger(expectedVersion) || !deliveryDate || notes.length > 1000 || recipientName.length > 200 || deliveryAddress.length > 500 || orderReference.length > 200 || req.body.confirmation !== 'UPDATE_DELIVERY_NOTE_DRAFT') throw new Error('delivery_note_input_invalid');
    const { normalized, sourceIds } = normalizeDeliveryItems(req.body.items);
    const note = await db.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${req.tenantId!}, 0))`);
      const current = await tx.deliveryNote.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include: { project: { select: { quoteId: true } }, items: true } });
      if (!current) throw new Error('delivery_note_not_found');
      if (current.status !== DeliveryNoteStatus.DRAFT) throw new Error('delivery_note_draft_locked');
      if (current.version !== expectedVersion) throw new Error('delivery_note_version_conflict');
      await validateDeliverySources(tx, req.tenantId!, current.projectId, current.project.quoteId, normalized, sourceIds, current.id);
      const changed = await tx.deliveryNote.updateMany({
        where: { id: current.id, organizationId: req.tenantId!, version: expectedVersion, status: DeliveryNoteStatus.DRAFT },
        data: { ...(req.body.documentTemplate !== undefined ? { documentTemplate: parseDocumentTemplate(req.body.documentTemplate)! as unknown as Prisma.InputJsonValue } : {}), deliveryDate, recipientName: recipientName || null, deliveryAddress: deliveryAddress || null, orderReference: orderReference || null, notes: notes || null, version: { increment: 1 } },
      });
      if (changed.count !== 1) throw new Error('delivery_note_version_conflict');
      await tx.deliveryNoteItem.deleteMany({ where: { deliveryNoteId: current.id } });
      await tx.deliveryNoteItem.createMany({ data: normalized.map((item) => ({ ...item, deliveryNoteId: current.id })) });
      const updated = await tx.deliveryNote.findUniqueOrThrow({ where: { id: current.id }, include: { items: true } });
      await audit(tx, req, 'DELIVERY_NOTE_DRAFT_UPDATED', current.id, { previousVersion: current.version, version: updated.version, itemCount: updated.items.length, deliveryDate: deliveryDate.toISOString().slice(0, 10) });
      return updated;
    });
    return res.json({ data: presentDeliveryNote(note, req.actorRole !== 'USER') });
  } catch (error) { return fail(res, error); }
});

router.get('/:id/pdf', requireDeliveryRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const includePrices = req.query.includePrices === 'true' && (req.actorRole === 'ADMIN' || req.actorRole === 'MANAGER');
    const orientation = req.query.orientation === 'landscape' ? 'landscape' : req.query.orientation === 'portrait' ? 'portrait' : null;
    if (!orientation) throw new Error('delivery_note_orientation_invalid');
    if (req.query.paper !== undefined && !['digital', 'letterhead'].includes(String(req.query.paper))) throw new Error('document_paper_invalid');
    const note = await db.deliveryNote.findFirst({
      where: { id: req.params.id, organizationId: req.tenantId! },
      include: {
        project: { select: { number: true, name: true } },
        organization: { select: { name: true, legalName: true, street: true, postalCode: true, city: true, phone: true, email: true, website: true, taxNumber: true, vatId: true, iban: true, bic: true, logoUrl: true, primaryColor: true } },
        customer: { select: { number: true, legalName: true, displayName: true } },
        items: true,
      },
    });
    if (!note) throw new Error('delivery_note_not_found');
    const pdf = await renderDeliveryNotePdf({ documentTemplate: parseDocumentTemplate(note.documentTemplate) ?? undefined, paper: req.query.paper === 'letterhead' ? 'letterhead' : 'digital', orientation, organizationName: note.organization.name, organization: note.organization, customer: note.customer, includePrices, note, project: note.project, items: note.items.map(item => ({ ...item, ...positionTitleFields(item.metadata) })) });
    res.type('application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${deliveryNotePdfFilename(note.number, note.version)}"`);
    return res.send(pdf);
  } catch (error) { return fail(res, error); }
});

router.get('/:id/history', requireDeliveryRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const entityId = req.params.id;
    if (!await db.deliveryNote.findFirst({ where: { id: entityId, organizationId }, select: { id: true } })) throw new Error('delivery_note_not_found');
    const scope = { organizationId, entityId, entityType: 'DeliveryNote', action: { in: deliveryHistoryActions } };
    const cursorId = req.query.cursor;
    if (cursorId !== undefined && (typeof cursorId !== 'string' || !cursorId || cursorId.length > 200)) throw new Error('delivery_note_history_cursor_invalid');
    const cursor = typeof cursorId === 'string' ? await db.procurementAuditEvent.findFirst({ where: { ...scope, id: cursorId }, select: { id: true, occurredAt: true } }) : null;
    if (cursorId && !cursor) throw new Error('delivery_note_history_cursor_invalid');
    const events = await db.procurementAuditEvent.findMany({
      where: { ...scope, ...(cursor ? { OR: [{ occurredAt: { lt: cursor.occurredAt } }, { occurredAt: cursor.occurredAt, id: { lt: cursor.id } }] } : {}) },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: 21,
      select: { id: true, action: true, actorId: true, actorRole: true, occurredAt: true, payload: true },
    });
    const page = events.slice(0, 20);
    return res.json({ data: { entries: page.map((event) => { const payload = historyPayload(event.payload); return { id: event.id, action: event.action, actorId: event.actorId, actorRole: event.actorRole, occurredAt: event.occurredAt, previousStatus: typeof payload.previousStatus === 'string' ? payload.previousStatus.toLowerCase() : null, status: typeof payload.status === 'string' ? payload.status.toLowerCase() : null, previousVersion: typeof payload.previousVersion === 'number' ? payload.previousVersion : null, version: typeof payload.version === 'number' ? payload.version : null, deliveryDate: typeof payload.deliveryDate === 'string' ? payload.deliveryDate : null, itemCount: typeof payload.itemCount === 'number' ? payload.itemCount : null, reason: typeof payload.reason === 'string' ? payload.reason : null, acceptanceRecipient: typeof payload.acceptanceRecipient === 'string' ? payload.acceptanceRecipient : null, acceptanceOutcome: typeof payload.acceptanceOutcome === 'string' ? payload.acceptanceOutcome.toLowerCase() : null, acceptanceNote: typeof payload.acceptanceNote === 'string' ? payload.acceptanceNote : null, disputedItemCount: typeof payload.disputedItemCount === 'number' ? payload.disputedItemCount : null, resolutionNote: typeof payload.resolutionNote === 'string' ? payload.resolutionNote : null }; }), nextCursor: events.length > 20 ? page[page.length - 1].id : null } });
  } catch (error) { return fail(res, error); }
});

router.get('/:id', requireDeliveryRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try { const note = await db.deliveryNote.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include: { project: true, items: true } }); if (!note) throw new Error('delivery_note_not_found'); return res.json({ data: presentDeliveryNote(note, req.actorRole !== 'USER') }); }
  catch (error) { return fail(res, error); }
});

router.patch('/:id/status', requireDeliveryRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const next = typeof req.body.status === 'string' ? statusMap[req.body.status.toLowerCase() as keyof typeof statusMap] : undefined; const expectedVersion = Number(req.body.expectedVersion); const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''; const acceptanceRecipient = typeof req.body.acceptanceRecipient === 'string' ? req.body.acceptanceRecipient.trim() : ''; const acceptanceNote = typeof req.body.acceptanceNote === 'string' ? req.body.acceptanceNote.trim() : ''; const acceptanceOutcome = typeof req.body.acceptanceOutcome === 'string' ? req.body.acceptanceOutcome.toUpperCase() as DeliveryAcceptanceOutcome : undefined; const acceptanceSignature = next === DeliveryNoteStatus.ACCEPTED ? parsePngSignature(req.body.signatureDataUrl) : null;
    if (!next || !Number.isInteger(expectedVersion) || req.body.confirmation !== `SET_DELIVERY_NOTE_${next}` || (next === DeliveryNoteStatus.CANCELLED && (!reason || reason.length > 500)) || (next === DeliveryNoteStatus.ACCEPTED && (!acceptanceRecipient || acceptanceRecipient.length > 200 || !acceptanceOutcome || !Object.values(DeliveryAcceptanceOutcome).includes(acceptanceOutcome) || !acceptanceSignature || acceptanceNote.length > 1000 || (acceptanceOutcome === DeliveryAcceptanceOutcome.ACCEPTED_WITH_RESERVATION && !acceptanceNote)))) throw new Error('delivery_note_status_input_invalid');
    if ((next === DeliveryNoteStatus.SENT || next === DeliveryNoteStatus.CANCELLED) && req.actorRole === 'USER') return res.status(403).json({ error: 'Insufficient delivery permission' });
    const note = await db.$transaction(async (tx) => {
      const current = await tx.deliveryNote.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include: { items: true } }); if (!current) throw new Error('delivery_note_not_found'); if (current.version !== expectedVersion) throw new Error('delivery_note_version_conflict'); if (!canTransitionDeliveryNote(current.status, next)) throw new Error('delivery_note_transition_invalid'); if (next === DeliveryNoteStatus.SENT && deliveryNoteReleaseIssues(current).length) throw new Error('delivery_note_release_incomplete');
      let itemAcceptance: Array<{ id: string; acceptedQuantity: Prisma.Decimal; acceptanceNote: string | null }> = [];
      if (next === DeliveryNoteStatus.ACCEPTED) {
        if (acceptanceOutcome === DeliveryAcceptanceOutcome.ACCEPTED_WITHOUT_RESERVATION) {
          itemAcceptance = current.items.map((item) => ({ id: item.id, acceptedQuantity: item.deliveredQuantity, acceptanceNote: null }));
        } else {
          const input = Array.isArray(req.body.acceptanceItems) ? req.body.acceptanceItems : [];
          if (input.length !== current.items.length) throw new Error('delivery_note_item_acceptance_invalid');
          const seen = new Set<string>();
          itemAcceptance = input.map((entry: Record<string, unknown>) => {
            const id = typeof entry.id === 'string' ? entry.id : '';
            const item = current.items.find((candidate) => candidate.id === id);
            const quantityText = String(entry.acceptedQuantity ?? '');
            const itemNote = typeof entry.acceptanceNote === 'string' ? entry.acceptanceNote.trim() : '';
            if (!item || seen.has(id) || !/^\d+(?:\.\d{1,3})?$/.test(quantityText) || itemNote.length > 500) throw new Error('delivery_note_item_acceptance_invalid');
            seen.add(id);
            const acceptedQuantity = new Prisma.Decimal(quantityText);
            if (acceptedQuantity.lt(0) || acceptedQuantity.gt(item.deliveredQuantity) || (acceptedQuantity.lt(item.deliveredQuantity) && !itemNote)) throw new Error('delivery_note_item_acceptance_invalid');
            return { id, acceptedQuantity, acceptanceNote: itemNote || null };
          });
          if (!itemAcceptance.some((entry) => entry.acceptedQuantity.lt(current.items.find((item) => item.id === entry.id)!.deliveredQuantity))) throw new Error('delivery_note_item_acceptance_invalid');
        }
      }
      const now = new Date(); const changed = await tx.deliveryNote.updateMany({ where: { id: current.id, organizationId: req.tenantId!, version: expectedVersion, status: current.status }, data: { status: next, version: { increment: 1 }, signedAt: next === DeliveryNoteStatus.DELIVERED ? now : current.signedAt, deliveredAt: next === DeliveryNoteStatus.DELIVERED ? now : current.deliveredAt, deliveredBy: next === DeliveryNoteStatus.DELIVERED ? req.actorId! : current.deliveredBy, acceptedAt: next === DeliveryNoteStatus.ACCEPTED ? now : current.acceptedAt, acceptedBy: next === DeliveryNoteStatus.ACCEPTED ? req.actorId! : current.acceptedBy, acceptanceRecipient: next === DeliveryNoteStatus.ACCEPTED ? acceptanceRecipient : current.acceptanceRecipient, acceptanceOutcome: next === DeliveryNoteStatus.ACCEPTED ? acceptanceOutcome : current.acceptanceOutcome, acceptanceNote: next === DeliveryNoteStatus.ACCEPTED ? acceptanceNote || null : current.acceptanceNote, acceptanceSignature: next === DeliveryNoteStatus.ACCEPTED ? acceptanceSignature!.content : current.acceptanceSignature, acceptanceSignatureMimeType: next === DeliveryNoteStatus.ACCEPTED ? 'image/png' : current.acceptanceSignatureMimeType, acceptanceSignatureSha256: next === DeliveryNoteStatus.ACCEPTED ? acceptanceSignature!.sha256 : current.acceptanceSignatureSha256, cancelledAt: next === DeliveryNoteStatus.CANCELLED ? now : current.cancelledAt, cancelledBy: next === DeliveryNoteStatus.CANCELLED ? req.actorId! : current.cancelledBy, cancellationReason: next === DeliveryNoteStatus.CANCELLED ? reason : current.cancellationReason } }); if (changed.count !== 1) throw new Error('delivery_note_version_conflict');
      for (const item of itemAcceptance) await tx.deliveryNoteItem.update({ where: { id: item.id }, data: { acceptedQuantity: item.acceptedQuantity, acceptanceNote: item.acceptanceNote } });
      const updated = await tx.deliveryNote.findUniqueOrThrow({ where: { id: current.id }, include: { items: true } }); await audit(tx, req, 'DELIVERY_NOTE_STATUS_CHANGED', current.id, { previousStatus: current.status, status: next, previousVersion: current.version, version: updated.version, reason: reason || null, acceptanceRecipient: acceptanceRecipient || null, acceptanceOutcome: acceptanceOutcome || null, acceptanceNote: acceptanceNote || null, acceptanceSignatureSha256: acceptanceSignature?.sha256 ?? null, disputedItemCount: itemAcceptance.filter((entry) => entry.acceptanceNote).length }); return updated;
    });
    return res.json({ data: presentDeliveryNote(note, req.actorRole !== 'USER') });
  } catch (error) { return fail(res, error); }
});

router.patch('/:id/reservation', requireDeliveryRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const expectedVersion = Number(req.body.expectedVersion);
    const resolutionNote = typeof req.body.resolutionNote === 'string' ? req.body.resolutionNote.trim() : '';
    if (!Number.isInteger(expectedVersion) || !resolutionNote || resolutionNote.length > 1000 || req.body.confirmation !== 'RESOLVE_DELIVERY_NOTE_RESERVATION') throw new Error('delivery_note_reservation_input_invalid');
    const note = await db.$transaction(async (tx) => {
      const current = await tx.deliveryNote.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! } });
      if (!current) throw new Error('delivery_note_not_found');
      if (current.version !== expectedVersion) throw new Error('delivery_note_version_conflict');
      if (current.status !== DeliveryNoteStatus.ACCEPTED || current.acceptanceOutcome !== DeliveryAcceptanceOutcome.ACCEPTED_WITH_RESERVATION || current.reservationResolvedAt) throw new Error('delivery_note_reservation_not_open');
      const now = new Date();
      const changed = await tx.deliveryNote.updateMany({ where: { id: current.id, organizationId: req.tenantId!, version: expectedVersion, reservationResolvedAt: null }, data: { reservationResolvedAt: now, reservationResolvedBy: req.actorId!, reservationResolutionNote: resolutionNote, version: { increment: 1 } } });
      if (changed.count !== 1) throw new Error('delivery_note_version_conflict');
      const updated = await tx.deliveryNote.findUniqueOrThrow({ where: { id: current.id }, include: { items: true } });
      await audit(tx, req, 'DELIVERY_NOTE_RESERVATION_RESOLVED', current.id, { previousVersion: current.version, version: updated.version, resolutionNote });
      return updated;
    });
    return res.json({ data: presentDeliveryNote(note, req.actorRole !== 'USER') });
  } catch (error) { return fail(res, error); }
});

export default router;
