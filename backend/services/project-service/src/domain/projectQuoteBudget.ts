import { createHash } from 'node:crypto';
import { isProjectQuoteBudgetProposal, positionTitleFields, readQuotePositionCalculation, type ProjectQuoteBudgetProposal } from '@bauplan/common';
import { Prisma } from '@bauplan/database';

type ProjectQuoteLink = { quoteId: string | null; customerId: string };
const maxPositions = 500;

export async function readProjectQuotePositions(tx: Prisma.TransactionClient, organizationId: string, project: ProjectQuoteLink) {
  if (!project.quoteId) return null;
  const quote = await tx.quote.findFirst({
    where: { id: project.quoteId, organizationId, customerId: project.customerId, currency: 'EUR',
      status: { in: ['APPROVED', 'CONVERTED'] }, nextRevision: { is: null } },
    select: {
      id: true, number: true, updatedAt: true, totalAmount: true,
      items: {
        orderBy: [{ position: 'asc' }, { id: 'asc' }], take: maxPositions + 1,
        select: { id: true, position: true, description: true, metadata: true, quantity: true, unitPrice: true,
          calculation: { select: { calculation: true } } },
      },
    },
  });
  if (!quote || quote.items.length === 0 || quote.items.length > maxPositions) return null;

  const positions = quote.items.map(item => {
    const basis = readQuotePositionCalculation(item.calculation?.calculation);
    // Eligibility requires reconciled offer quantities and sales prices as well as a saved cost amount.
    const valid = basis && item.quantity.eq(basis.quantity) && item.unitPrice.eq(basis.salesPerUnit);
    return { positionId: item.id, position: item.position, title: positionTitleFields(item.metadata).title ?? item.description,
      basis: valid ? basis : null };
  });
  return { quoteId: quote.id, quoteNumber: quote.number, updatedAt: quote.updatedAt, totalAmount: quote.totalAmount, positions };
}

export async function readProjectQuoteBudget(
  tx: Prisma.TransactionClient, organizationId: string, project: ProjectQuoteLink,
): Promise<ProjectQuoteBudgetProposal | null> {
  const quote = await readProjectQuotePositions(tx, organizationId, project);
  if (!quote) return null;
  const { quoteId, quoteNumber, positions, updatedAt } = quote;
  const covered = positions.flatMap(({ basis }) => basis?.plannedNet != null ? [{ plannedNet: basis.plannedNet, salesNet: basis.salesNet }] : []);
  const complete = covered.length === positions.length;
  const total = (key: 'plannedNet' | 'salesNet') => covered.reduce((sum, position) => sum.plus(position[key]), new Prisma.Decimal(0));
  if (complete && !quote.totalAmount.eq(total('salesNet'))) return null;

  const fingerprint = createHash('sha256').update(JSON.stringify([
    quoteId, quoteNumber, updatedAt, positions.map(({ positionId, basis }) => ({ positionId, basis })),
  ])).digest('hex');
  const proposal = { quoteId, quoteNumber, fingerprint, positionCount: positions.length,
    coveredCount: covered.length, amount: complete ? total('plannedNet').toFixed(2) : null };
  return isProjectQuoteBudgetProposal(proposal) ? proposal : null;
}
