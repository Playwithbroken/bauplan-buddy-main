import { createHash } from 'node:crypto';
import { Prisma } from './generated';

export async function readCompletedOfferPosition(tx: Prisma.TransactionClient, organizationId: string, projectId: string, quoteItemId: string) {
  const project = await tx.project.findFirst({
    where: { id: projectId, organizationId, status: 'COMPLETED', quoteId: { not: null } },
    select: { quoteId: true, customerId: true, name: true, number: true },
  });
  if (!project?.quoteId) return null;
  const item = await tx.quoteItem.findFirst({
    where: { id: quoteItemId, quoteId: project.quoteId, quote: { organizationId, customerId: project.customerId,
      currency: 'EUR', status: { in: ['APPROVED', 'CONVERTED'] }, nextRevision: { is: null } } },
    select: { id: true, position: true, description: true, metadata: true, quantity: true, unit: true,
      quote: { select: { number: true } } },
  });
  if (!item || !item.quantity.gt(0) || item.quantity.gt(1000000) || item.quantity.decimalPlaces() > 8 || !item.unit.trim()) return null;
  return { project, item, quoteId: project.quoteId };
}

export async function readLaborExperienceBasis(tx: Prisma.TransactionClient, organizationId: string, projectId: string, quoteItemId: string) {
  const completed = await readCompletedOfferPosition(tx, organizationId, projectId, quoteItemId);
  if (!completed) return null;
  const { project, item } = completed;
  const assignments = await tx.projectLaborOfferAssignment.findMany({
    where: { quoteItemId, entry: { organizationId, projectId, status: 'APPROVED' } },
    orderBy: { entryId: 'asc' }, take: 2001,
    select: { version: true, entry: { select: { id: true, minutes: true, version: true, workDate: true, approvedAt: true } } },
  });
  if (!assignments.length || assignments.length > 2000 || assignments.some(({ entry }) => !entry.approvedAt || entry.minutes < 1 || entry.minutes > 1440)) return null;
  const bookedMinutes = assignments.reduce((sum, { entry }) => sum + entry.minutes, 0);
  const hoursPerUnit = new Prisma.Decimal(bookedMinutes).div(60).div(item.quantity).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);
  if (!hoursPerUnit.gt(0) || hoursPerUnit.gt(1000000)) return null;
  const quantity = item.quantity.toFixed();
  const fingerprint = createHash('sha256').update(JSON.stringify([
    organizationId, projectId, project.quoteId, item.id, quantity, item.unit, assignments,
  ])).digest('hex');
  return {
    fingerprint, quoteItemId: item.id, position: item.position, quoteNumber: item.quote.number,
    title: item.description.trim().slice(0, 200) || `Position ${item.position}`, description: item.description.slice(0, 4000),
    metadata: item.metadata, unit: item.unit,
    projectId, projectName: project.name, projectNumber: project.number,
    quantity, bookedMinutes, hoursPerUnit: hoursPerUnit.toFixed(3), bookingCount: assignments.length,
    bookingIds: assignments.map(({ entry }) => entry.id),
  };
}
