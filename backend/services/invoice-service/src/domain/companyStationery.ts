import { Prisma } from '@bauplan/database';
import { defaultDocumentTemplate, documentKinds, parseDocumentTemplate, type CompanyStationeryUpdate, type DocumentTemplateVersions } from '@bauplan/common';

/** Runs inside the caller's transaction; locks match the ordinary per-kind PUT. */
export async function applyCompanyStationery(tx: Prisma.TransactionClient, organizationId: string, actorId: string, input: CompanyStationeryUpdate) {
  for (const kind of documentKinds) {
    await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`document-template:${organizationId}:company:${kind}`}))::text AS "lock"`);
  }
  const rows = await tx.documentTemplateProfile.findMany({ where: { organizationId, profileKey: 'company', kind: { in: [...documentKinds] } } });
  const plans = documentKinds.map(kind => {
    const existing = rows.find(row => row.kind === kind);
    if ((existing?.version ?? 0) !== input.expectedVersions[kind]) throw new Error('document_template_version_conflict');
    const template = existing ? parseDocumentTemplate(existing.template) : defaultDocumentTemplate(kind);
    if (!template) throw new Error('document_template_existing_invalid');
    return { kind, existing, nextVersion: (existing?.version ?? 0) + 1, template: { ...template, letterhead: input.letterhead, layout: { ...input.layout } } };
  });
  const versions = {} as DocumentTemplateVersions;
  for (const plan of plans) {
    const data = { template: plan.template as unknown as Prisma.InputJsonValue, updatedBy: actorId };
    if (plan.existing) await tx.documentTemplateProfile.update({ where: { id: plan.existing.id }, data: { ...data, version: { increment: 1 } } });
    else await tx.documentTemplateProfile.create({ data: { organizationId, profileKey: 'company', customerId: null, kind: plan.kind, ...data } });
    versions[plan.kind] = plan.nextVersion;
  }
  return { versions };
}
