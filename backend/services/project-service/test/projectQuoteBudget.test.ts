import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateQuotePosition } from '@bauplan/common';
import { Prisma } from '@bauplan/database';
import { readProjectQuoteBudget } from '../src/domain/projectQuoteBudget';

const link = { quoteId: 'quote-a', customerId: 'customer-a' };
const inputs = { materialCost: '3.3333', laborHours: '0.125', laborRate: '42.50', equipmentCost: '0.0049',
  subcontractorCost: '0.0049', overheadPercent: '12.50', riskPercent: '7.50', marginPercent: '10.00', explicitUnitPrice: '0' };
const calculation = calculateQuotePosition('2.5', inputs)!;
const position = { id: 'item-a', quantity: new Prisma.Decimal('2.5'), unitPrice: new Prisma.Decimal('11.52'), calculation: { calculation } };
const quote = { id: link.quoteId, number: 'ANG-1', updatedAt: new Date('2026-11-23T09:00:00Z'),
  totalAmount: new Prisma.Decimal('28.80'), items: [position] };
const reader = (findFirst: (args: unknown) => unknown) => ({ quote: { findFirst } }) as unknown as Prisma.TransactionClient;

test('proposes saved planned costs, including cent rounding, only from the linked customer and company', async () => {
  const tx = reader(args => {
    assert.deepEqual((args as { where: unknown }).where, {
      id: 'quote-a', organizationId: 'company-a', customerId: 'customer-a', currency: 'EUR',
      status: { in: ['APPROVED', 'CONVERTED'] }, nextRevision: { is: null },
    });
    return quote;
  });
  const first = await readProjectQuoteBudget(tx, 'company-a', link);
  assert.equal(first?.amount, '26.18');
  assert.equal(first?.coveredCount, 1);
  assert.equal(first?.fingerprint, (await readProjectQuoteBudget(tx, 'company-a', link))?.fingerprint);
  const later = await readProjectQuoteBudget(reader(() => ({ ...quote, updatedAt: new Date('2026-11-23T09:01:00Z') })), 'company-a', link);
  assert.notEqual(first?.fingerprint, later?.fingerprint);
});

test('unknown, stale or inconsistent position costs count as uncovered, never as zero', async () => {
  for (const missing of [
    { ...position, id: 'item-b', calculation: null },
    { ...position, id: 'item-b', quantity: new Prisma.Decimal(3) },
    { ...position, id: 'item-b', calculation: { calculation: { ...calculation, plannedNet: '0.00' } } },
  ]) {
    const tx = reader(() => ({ ...quote, items: [position, missing] }));
    const proposal = await readProjectQuoteBudget(tx, 'company-a', link);
    assert.equal(proposal?.positionCount, 2);
    assert.equal(proposal?.coveredCount, 1);
    assert.equal(proposal?.amount, null);
  }
});

test('rejects a fully populated calculation when the offer total differs from its positions', async () => {
  const tx = reader(() => ({ ...quote, totalAmount: new Prisma.Decimal('26.99') }));
  assert.equal(await readProjectQuoteBudget(tx, 'company-a', link), null);
});
