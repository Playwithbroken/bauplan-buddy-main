import { Prisma } from '@bauplan/database';
import { createHash } from 'node:crypto';
import type { CompanyDetailsUpdate } from '../../../../common/src/companyProfileDetails';

/** SQL compares the changed fields while holding the normal organization row lock. */
export async function updateCompanyProfileDetails(tx: Prisma.TransactionClient, organizationId: string, input: CompanyDetailsUpdate) {
  const expected = { ...input.expectedValues };
  if (typeof expected.logoUrl === 'string' && /^sha256:[a-f0-9]{64}$/.test(expected.logoUrl)) {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`);
    const current = await tx.organization.findUnique({ where: { id: organizationId }, select: { logoUrl: true } });
    if (typeof current?.logoUrl !== 'string' || 'sha256:' + createHash('sha256').update(current.logoUrl).digest('hex') !== expected.logoUrl) throw new Error('company_profile_details_conflict');
    delete expected.logoUrl;
  }
  const result = await tx.organization.updateMany({ where: { id: organizationId, ...expected }, data: input.changes });
  if (result.count !== 1) throw new Error('company_profile_details_conflict');
  return tx.organization.findUniqueOrThrow({ where: { id: organizationId } });
}
