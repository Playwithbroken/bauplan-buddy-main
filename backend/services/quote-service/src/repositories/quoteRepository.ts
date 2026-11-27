// @ts-nocheck
import { getPrismaClient, QuoteStatus } from '@bauplan/database';

const prisma = getPrismaClient();

export const findQuoteById = async (id: string, organizationId: string, includeTenderOriginals = false): Promise<any | null> => {
  return prisma.quote.findFirst({
    where: { 
      id,
      organizationId 
    },
    include: {
      items: includeTenderOriginals ? { include: { tenderOriginal: { select: { id: true, organizationId: true, fileName: true, sha256: true, byteSize: true } } } } : true,
      previousRevision: true,
      nextRevision: true,
      customer: {
        select: {
          number: true, legalName: true, displayName: true, legacyAddress: true, phone: true, email: true,
          addresses: { select: { type: true, street: true, additionalLine: true, postalCode: true, city: true, countryCode: true, isDefault: true } },
          contacts: { select: { firstName: true, lastName: true, phone: true, email: true, isPrimary: true } },
        },
      },
      projects: { select: { id: true }, take: 1 },
      dispatches: { select: { id: true }, take: 1 },
      customerOrderConfirmation: { select: { id: true } },
    }
  });
};

export const markQuoteConverted = async (id: string, organizationId: string): Promise<void> => {
  await prisma.quote.updateMany({
    where: { 
      id,
      organizationId 
    },
    data: {
      status: QuoteStatus.CONVERTED
    }
  });
};
