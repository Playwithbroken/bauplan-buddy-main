import {
  calculateProcurementMigrationHash,
  type ProcurementMigrationSource,
} from './procurementMigration';

export interface ProcurementImportReceiptSnapshot {
  id: string;
  sourceHash: string;
  purchaseOrderCount: number;
  goodsReceiptCount: number;
  supplierInvoiceCount: number;
  importedBy: string;
  importedAt: Date;
}

export interface ProcurementImportedSourceIds {
  purchaseOrders: string[];
  goodsReceipts: string[];
  supplierInvoices: string[];
}

interface IdentityCheck {
  expected: number;
  found: number;
  missingLocalIds: string[];
  unexpectedLocalIds: string[];
}

const compareIdentities = (expectedIds: string[], foundIds: string[]): IdentityCheck => {
  const expected = new Set(expectedIds);
  const found = new Set(foundIds);
  return {
    expected: expected.size,
    found: found.size,
    missingLocalIds: [...expected].filter((id) => !found.has(id)).sort(),
    unexpectedLocalIds: [...found].filter((id) => !expected.has(id)).sort(),
  };
};

export const verifyProcurementMigration = (
  source: ProcurementMigrationSource,
  receipt: ProcurementImportReceiptSnapshot | null,
  imported: ProcurementImportedSourceIds,
) => {
  const sourceHash = calculateProcurementMigrationHash(source);
  const checks = {
    purchaseOrders: compareIdentities(
      source.purchaseOrders.map((item) => item.id),
      imported.purchaseOrders,
    ),
    goodsReceipts: compareIdentities(
      source.goodsReceipts.map((item) => item.id),
      imported.goodsReceipts,
    ),
    supplierInvoices: compareIdentities(
      source.supplierInvoices.map((item) => item.id),
      imported.supplierInvoices,
    ),
  };
  const identitiesMatch = Object.values(checks).every(
    (check) => check.missingLocalIds.length === 0 && check.unexpectedLocalIds.length === 0,
  );
  const receiptCountsMatch = receipt !== null
    && receipt.purchaseOrderCount === checks.purchaseOrders.expected
    && receipt.goodsReceiptCount === checks.goodsReceipts.expected
    && receipt.supplierInvoiceCount === checks.supplierInvoices.expected;
  const sourceHashMatches = receipt?.sourceHash === sourceHash;
  const verified = Boolean(receipt) && sourceHashMatches && receiptCountsMatch && identitiesMatch;

  return {
    status: verified
      ? 'verified'
      : !receipt
        ? 'not_imported'
        : !sourceHashMatches
          ? 'source_hash_mismatch'
          : 'record_mismatch',
    verified,
    sourceHash,
    sourceHashMatches,
    receiptCountsMatch,
    checks,
  } as const;
};
